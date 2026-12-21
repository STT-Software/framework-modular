import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PedidosOperationApiError, type StorefrontOrder } from "../api/pedidosOperationApi";
import { confirmationError, confirmStorefrontOrder, discardPendingOrder, readPendingOrder } from "./pendingStorefrontOrder";

const order: StorefrontOrder = {
  catalogVersion: 1, policyVersion: 2, customerName: "Laura Pérez", customerPhone: "3101234567",
  modality: "delivery", address: "Calle 10", promotion: false,
  items: [{ productId: "coffee", variant: "large", quantity: 2 }, { productId: "tea", quantity: 1 }],
};
const receipt = { id: "order-id", code: "P-007", currency: "COP", total: 37000.75 };
const network = new PedidosOperationApiError("network", null, "offline");
const minimum = new PedidosOperationApiError("validation", 400, "invalid", { total: ["below-minimum-order"] });

describe("storefront confirmation errors", () => {
  it.each([
    network, new PedidosOperationApiError("timeout", null, "timeout"),
    new PedidosOperationApiError("server", 500, "failure"),
    new PedidosOperationApiError("validation", 503, "failure", minimum.fields, "out-of-hours"),
    new SyntaxError("incomplete response"),
  ])("keeps uncertain confirmations separate from business rules (%s)", error => {
    const { uncertain, message } = confirmationError(error);
    expect(uncertain).toBe(true);
    expect(message).toContain("pudo haberse registrado");
    expect(message).toContain("Verificar pedido");
    expect(message).not.toMatch(/horario|mínimo|catálogo/i);
  });

  it.each([
    [new PedidosOperationApiError("validation", 409, "closed", { outOfHoursMessage: ["Abrimos el lunes."] }, "out-of-hours"), "fuera de horario. Abrimos el lunes."],
    [minimum, "mínimo de compra"],
    [new PedidosOperationApiError("validation", 409, "conflict", {}, "concurrent-change"), "Actualiza el catálogo"],
    [new PedidosOperationApiError("validation", 400, "invalid", { items: ["unavailable"] }), "variante ya no está disponible"],
    [new PedidosOperationApiError("validation", 400, "invalid"), "datos ingresados"],
  ] as const)("explains a confirmed rejection (%s)", (error, expected) => {
    expect(confirmationError(error)).toEqual({ uncertain: false, message: expect.stringContaining(expected) });
  });
});

describe("storefront retries", () => {
  const values = new Map<string, string>();
  beforeEach(() => {
    values.clear();
    vi.stubGlobal("sessionStorage", {
      setItem: (key: string, value: string) => values.set(key, value),
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each([
    ["customerName", "nombre completo"], ["customerPhone", "teléfono"], ["address", "dirección"],
  ] as const)("clears pending storage and reports a definitive 400 for %s", async (field, label) => {
    const first = await confirmStorefrontOrder("shop", order, null, async () => { throw network; });
    const response = await confirmStorefrontOrder("shop", order, first.pending, async () => {
      throw new PedidosOperationApiError("validation", 400, "bad request", { [field]: ["invalid"] });
    });
    expect(response.fieldErrors?.[field]).toContain(label);
    expect(response.error).toContain(label);
    expect(response.error).not.toContain("conexión");
    expect(response.pending).toBeNull();
    expect(values.size).toBe(0);
  });

  it("trims before hashing and sending and ignores a pickup address across reloads", async () => {
    for (const modality of ["pickup", "delivery"] as const) {
      const expected = { ...order, modality, address: modality === "pickup" ? undefined : order.address };
      const request = { ...order, modality, customerName: " Laura Pérez  ", customerPhone: " 3101234567 ", address: " Calle 10 " };
      const failed = vi.fn(async () => { throw network; });
      const first = await confirmStorefrontOrder("shop", request, null, failed);
      expect(failed).toHaveBeenCalledWith("shop", expected, first.pending?.key);
      const restored = readPendingOrder("shop");
      expect(restored?.fingerprint).toMatch(/^[a-f0-9]{64}$/);
      const send = vi.fn(async () => receipt);
      expect((await confirmStorefrontOrder("shop", expected, restored, send)).receipt).toEqual(receipt);
      expect(send).toHaveBeenCalledWith("shop", expected, first.pending?.key);
    }
  });

  it("persists before sending and replays the original key and versions after reload in another item order", async () => {
    const send = vi.fn(async (_business: string, _input: StorefrontOrder, key: string) => {
      expect(readPendingOrder("shop")?.key).toBe(key);
      return receipt;
    });
    const first = await confirmStorefrontOrder("shop", order, null, async (business, input, key) => {
      await send(business, input, key);
      throw network;
    });
    expect(readPendingOrder("other")).toBeNull();
    const raw = [...values.values()][0];
    for (const text of ["Laura", "3101234567", "Calle 10", "coffee", "large"]) expect(raw).not.toContain(text);
    const restored = readPendingOrder("shop");
    expect(restored).toEqual(first.pending);
    expect(restored?.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    const rebuilt = { ...order, catalogVersion: 2, policyVersion: 3, items: [...order.items].reverse() };
    const retry = await confirmStorefrontOrder("shop", rebuilt, restored, send);
    expect(send).toHaveBeenLastCalledWith("shop", { ...order, items: rebuilt.items }, first.pending?.key);
    expect(retry.receipt).toEqual(receipt);
    expect(retry.pending).toBeNull();
    expect(readPendingOrder("shop")).toBeNull();
  });

  it("protects a pending order until explicitly discarded and clears definitive rejections", async () => {
    const first = await confirmStorefrontOrder("shop", order, null, async () => { throw network; });
    const reject = vi.fn(async () => { throw minimum; });
    for (const change of [
      { promotion: true }, { customerPhone: "3110000000" }, { customerName: "Maria" },
      { address: "Otra calle" }, { items: order.items.slice(1) },
    ]) {
      const result = await confirmStorefrontOrder("shop", { ...order, ...change }, first.pending, reject);
      expect(result.pending).toEqual(first.pending);
      expect(result.error).toContain("no coinciden");
    }
    expect(reject).not.toHaveBeenCalled();
    discardPendingOrder("shop");
    expect(readPendingOrder("shop")).toBeNull();
    const next = await confirmStorefrontOrder("shop", order, null, async () => { throw network; });
    expect(next.pending?.key).not.toBe(first.pending?.key);
    const rejected = await confirmStorefrontOrder("shop", order, next.pending, reject);
    expect(rejected.pending).toBeNull();
    expect(readPendingOrder("shop")).toBeNull();
  });

  it.each(["normal", "blocked storage", "missing Web Crypto"])("reuses the key on direct retry with %s", async mode => {
    if (mode === "blocked storage") vi.stubGlobal("sessionStorage", undefined);
    if (mode === "missing Web Crypto") vi.stubGlobal("crypto", undefined);
    const first = await confirmStorefrontOrder("shop", order, null, async () => { throw network; });
    if (mode !== "normal") expect(values.size).toBe(0);
    const send = vi.fn(async () => receipt);
    const result = await confirmStorefrontOrder("shop", order, first.pending, send);
    expect(send).toHaveBeenCalledWith("shop", order, first.pending?.key);
    expect(result.receipt).toEqual(receipt);
    expect(values.size).toBe(0);
  });
});
