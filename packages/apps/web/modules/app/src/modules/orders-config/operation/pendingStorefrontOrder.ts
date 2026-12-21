import {
  catalogApi, makeIdempotencyKey, PedidosOperationApiError, type StorefrontOrder, type StorefrontReceipt,
} from "../api/pedidosOperationApi";
import { customerMessages, normalizeCustomer, type CustomerErrors } from "./storefrontCustomer";

type Versions = Pick<StorefrontOrder, "catalogVersion" | "policyVersion">;
type PendingOrder = Versions & { key: string; fingerprint: string };
type Confirmation = { receipt: StorefrontReceipt | null; pending: PendingOrder | null; error: string; fieldErrors?: CustomerErrors };

const storageKey = (businessId: string) => "pedidos:pending-order:" + businessId;
const isDigest = (value: string) => /^[a-f0-9]{64}$/.test(value);

export function readPendingOrder(businessId: string): PendingOrder | null {
  try {
    const raw = sessionStorage.getItem(storageKey(businessId));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (typeof value?.key === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(value.key) &&
        typeof value.fingerprint === "string" && isDigest(value.fingerprint) &&
        Number.isSafeInteger(value.catalogVersion) && value.catalogVersion > 0 &&
        Number.isSafeInteger(value.policyVersion) && value.policyVersion >= 0) {
      const { key, fingerprint, catalogVersion, policyVersion } = value;
      return { key, fingerprint, catalogVersion, policyVersion };
    }
  } catch {
    // Storage may be unavailable or contain an incomplete entry.
  }
  return null;
}

export function discardPendingOrder(businessId: string) {
  try {
    sessionStorage.removeItem(storageKey(businessId));
  } catch {
    // In-memory retries still work when storage is disabled.
  }
}

function persist(businessId: string, pending: PendingOrder) {
  if (!isDigest(pending.fingerprint)) return false;
  try {
    sessionStorage.setItem(storageKey(businessId), JSON.stringify(pending));
    return true;
  } catch {
    return false;
  }
}

async function orderFingerprint(input: StorefrontOrder) {
  const { customerName, customerPhone, address, modality, promotion, items } = input;
  const lines = items.map(({ productId, variant, quantity }) => JSON.stringify([productId, variant, quantity])).sort();
  const signature = JSON.stringify([customerName, customerPhone, address, modality, promotion, lines]);
  try {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(signature));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    // This value can only be compared in memory. Never store contact information.
    return signature;
  }
}

export function confirmationError(error: unknown): { uncertain: boolean; message: string; fieldErrors?: CustomerErrors } {
  if (!(error instanceof PedidosOperationApiError) || error.kind === "network" || error.kind === "timeout" ||
      error.status === null || error.status === 408 || error.status >= 500 || error.status < 400) {
    return {
      uncertain: true,
      message: "Se interrumpió la conexión antes de recibir la confirmación. El pedido pudo haberse registrado. Pulsa «Verificar pedido» con el mismo carrito antes de volver a comprar.",
    };
  }

  const { fields, code, status } = error;
  if (status === 400) {
    const fieldErrors: CustomerErrors = {};
    for (const field of Object.keys(customerMessages) as (keyof CustomerErrors)[]) {
      if (fields[field]?.length) fieldErrors[field] = customerMessages[field];
    }
    if (Object.keys(fieldErrors).length) {
      return { uncertain: false, message: Object.values(fieldErrors).join(" "), fieldErrors };
    }
  }
  let message = "No pudimos confirmar el pedido. Revisa los datos ingresados e inténtalo de nuevo.";
  if (code === "out-of-hours" || code === "pedidos-out-of-hours") {
    message = ["El negocio está fuera de horario.", fields.outOfHoursMessage?.[0]].filter(Boolean).join(" ");
  } else if (fields.total?.includes("below-minimum-order")) {
    message = "Tu pedido no alcanza el mínimo de compra. Agrega más productos para continuar.";
  } else if (code === "idempotency-key-reused") {
    message = "Este intento corresponde a otro pedido. Verifica con el negocio antes de volver a comprar.";
  } else if (fields.items?.length) {
    message = "Un producto o una variante ya no está disponible. Actualiza el catálogo y revisa tu carrito.";
  } else if (status === 409 || code === "concurrent-change") {
    message = "Cambió el catálogo o cambiaron las condiciones de compra. Actualiza el catálogo y revisa tu carrito.";
  } else if (status === 429) {
    message = "Hay demasiados intentos. Espera un momento antes de volver a confirmar.";
  }
  return { uncertain: false, message };
}

export async function confirmStorefrontOrder(
  businessId: string,
  order: StorefrontOrder,
  current: PendingOrder | null,
  send = catalogApi.order,
): Promise<Confirmation> {
  const input = { ...order, ...normalizeCustomer(order, order.modality) };
  const fingerprint = await orderFingerprint(input);
  if (current && current.fingerprint !== fingerprint) {
    return {
      pending: current, receipt: null,
      error: "Los datos no coinciden con el pedido pendiente. Revisa el nombre, teléfono, entrega, productos, cantidades, variantes y promoción. No enviamos otro pedido.",
    };
  }
  const pending = current ?? {
    key: makeIdempotencyKey("store"), fingerprint,
    catalogVersion: input.catalogVersion, policyVersion: input.policyVersion,
  };
  // Save before sending so even a reload during the request preserves the original attempt.
  const persisted = persist(businessId, pending);
  const { catalogVersion, policyVersion } = pending;
  try {
    const receipt = await send(businessId, { ...input, catalogVersion, policyVersion }, pending.key);
    discardPendingOrder(businessId);
    return { receipt, pending: null, error: "" };
  } catch (error) {
    const { message, uncertain, fieldErrors } = confirmationError(error);
    if (!uncertain) discardPendingOrder(businessId);
    const warning = uncertain && !persisted ? " No recargues esta página. Este navegador solo permite verificar aquí." : "";
    return { receipt: null, pending: uncertain ? pending : null, error: message + warning, fieldErrors };
  }
}
