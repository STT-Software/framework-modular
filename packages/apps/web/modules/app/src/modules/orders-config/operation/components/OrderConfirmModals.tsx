import { moneyDifference, parseMoney, roundMoney } from "../domain/money";
import { useEffect, useState } from "react";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  NoSymbolIcon,
  SquaresPlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import {
  CANCELLATION_CAUSES,
  CANCELLATION_CAUSE_LABELS,
  formatCOP,
  PAYMENT_METHOD_LABELS,
  type CancellationCause,
  type Order,
} from "../domain/order";
import { Modal } from "./Dialog";

// ---------------------------------------------------------------------------
// CancelOrderModal (single or bulk)
// ---------------------------------------------------------------------------

export interface CancelOrderConfirmPayload {
  cause: CancellationCause;
  reason: string;
}

export interface CancelOrderModalProps {
  open: boolean;
  order?: Order | null;
  bulkCount?: number;
  isAdmin?: boolean;
  blockedReason?: string | null;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payload: CancelOrderConfirmPayload) => void | Promise<void>;
}

export function CancelOrderModal({
  open,
  order,
  bulkCount = 0,
  isAdmin = true,
  blockedReason = null,
  busy = false,
  onClose,
  onConfirm,
}: CancelOrderModalProps) {
  const [cause, setCause] = useState<CancellationCause>("customer_request");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCause("customer_request");
      setReason("");
      setError(null);
    }
  }, [open, order?.id, bulkCount]);

  if (!open) return null;

  const isBulk = !order && bulkCount > 0;
  const title = isBulk
    ? `Cancelar ${bulkCount} ${bulkCount === 1 ? "pedido" : "pedidos"}`
    : `Cancelar pedido ${order?.code ?? ""}`;
  const effectiveBlockedReason =
    blockedReason ??
    (!isAdmin && order?.stage === "in_transit"
      ? "Solo el administrador puede cancelar un pedido en camino."
      : null);
  const blockedByPolicy = Boolean(effectiveBlockedReason);
  const cleanReason = reason.trim();
  const isOtherMissing = cause === "other" && cleanReason.length === 0;

  const handleConfirm = () => {
    if (effectiveBlockedReason) {
      setError(effectiveBlockedReason);
      return;
    }
    if (isOtherMissing) {
      setError("Describe el motivo cuando seleccionas «Otro motivo».");
      return;
    }
    setError(null);
    void onConfirm({ cause, reason: cleanReason });
  };

  return (
    <Modal isOpen onClose={onClose} label={title} className="w-[min(94vw,30rem)] overflow-hidden p-0">
      <div className="flex flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-400">
              <NoSymbolIcon className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink-title dark:text-white">{title}</h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {isBulk
                  ? "Los pedidos seleccionados pasarán al estado Cancelado."
                  : `El pedido de ${order?.customerName ?? "cliente"} pasará a Finalizadas como Cancelado.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <XMarkIcon className="size-4" />
          </button>
        </header>

        <div className="space-y-3 p-6">
          {order && (
            <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-gray-50 px-3.5 py-2.5 text-xs dark:border-gray-800 dark:bg-gray-950/50">
              <span className="font-semibold text-ink-body dark:text-gray-100">
                {order.code} · {order.customerName}
              </span>
              <span className="font-bold tabular-nums text-ink-body dark:text-white">
                {formatCOP(order.total)}
              </span>
            </div>
          )}

          {order?.paid && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Este pedido figura como <strong>pagado</strong>. Al cancelarlo quedará marcado con reembolso pendiente de revisión.
              </span>
            </div>
          )}

          {effectiveBlockedReason && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300"
            >
              <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{effectiveBlockedReason}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="cancel-order-cause"
              className="block text-xs font-bold text-ink-body dark:text-gray-200"
            >
              Causa de cancelación <span className="text-error-500">*</span>
            </label>
            <select
              id="cancel-order-cause"
              value={cause}
              disabled={busy || blockedByPolicy}
              onChange={(e) => {
                setCause(e.target.value as CancellationCause);
                if (error) setError(null);
              }}
              className="mt-1.5 h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-ink-body outline-none transition-colors focus:border-brand-300 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            >
              {CANCELLATION_CAUSES.map((item) => (
                <option key={item} value={item}>
                  {CANCELLATION_CAUSE_LABELS[item]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cancel-order-reason"
              className="block text-xs font-bold text-ink-body dark:text-gray-200"
            >
              Detalle adicional{" "}
              {cause === "other" ? (
                <span className="text-error-500">*</span>
              ) : (
                <span className="font-normal text-gray-400">(opcional)</span>
              )}
            </label>
            <textarea
              id="cancel-order-reason"
              rows={3}
              disabled={busy || blockedByPolicy}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                cause === "other"
                  ? "Describe obligatoriamente el motivo de la cancelación…"
                  : "Ej. Cliente solicitó cancelar o reprogramar para otra fecha…"
              }
              className="mt-1.5 w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs text-ink-body outline-none transition-colors placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            />
          </div>

          {error && (
            <p className="flex items-center gap-1.5 rounded-xl bg-error-50 px-3 py-2 text-xs font-medium text-error-600 dark:bg-error-500/15 dark:text-error-400">
              <ExclamationTriangleIcon className="size-4 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-3.5 dark:border-gray-800">
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Volver
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={busy || blockedByPolicy || isOtherMissing}
            onClick={handleConfirm}
          >
            {busy
              ? "Cancelando…"
              : isBulk
                ? `Cancelar (${bulkCount})`
                : "Confirmar cancelación"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// DeliverOrderModal (irreversible confirmation + payment closing)
// ---------------------------------------------------------------------------

export interface DeliverOrderConfirmPayload {
  recipientName: string;
  receivedAmount?: number;
  markPaid: boolean;
}

export interface DeliverOrderModalProps {
  open: boolean;
  order: Order | null;
  canCollectCash?: boolean;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payload: DeliverOrderConfirmPayload) => void | Promise<void>;
}

export function DeliverOrderModal({
  open,
  order,
  canCollectCash = true,
  busy = false,
  onClose,
  onConfirm,
}: DeliverOrderModalProps) {
  const [recipientName, setRecipientName] = useState("");
  const [receivedInput, setReceivedInput] = useState("");
  const [registerCollection, setRegisterCollection] = useState(true);

  useEffect(() => {
    if (!open || !order) return;
    setRecipientName(order.customerName);
    const isCashOrCod =
      order.paymentMethod === "cash" || order.paymentMethod === "cod";
    const defaultAmount =
      isCashOrCod && order.paidWith && moneyDifference(order.paidWith, order.total) >= 0
        ? order.paidWith
        : order.total;
    setReceivedInput(String(roundMoney(defaultAmount)));
    setRegisterCollection(!order.paid);
  }, [open, order]);

  if (!open || !order) return null;

  const isCashOrCod =
    order.paymentMethod === "cash" || order.paymentMethod === "cod";
  const blockedUnpaidCash = !order.paid && !canCollectCash;
  const requiresAmount = !order.paid && (isCashOrCod || registerCollection);
  const parsedReceived = parseMoney(receivedInput);
  const changeAmount = parsedReceived === null ? 0 : moneyDifference(parsedReceived, order.total);
  const amountError = !requiresAmount
    ? null
    : parsedReceived === null
      ? "Ingresa un monto válido con hasta dos decimales."
      : changeAmount < 0
        ? `El monto recibido debe ser al menos ${formatCOP(order.total)}.`
        : null;

  const handleConfirm = () => {
    if (blockedUnpaidCash || amountError) return;
    void onConfirm({
      recipientName: recipientName.trim() || order.customerName,
      receivedAmount: requiresAmount ? parsedReceived ?? undefined : undefined,
      markPaid: true,
    });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      label={`Confirmar entrega de ${order.code}`}
      className="w-[min(94vw,30rem)] overflow-hidden p-0"
    >
      <div className="flex flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircleIcon className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink-title dark:text-white">
                Marcar como entregado
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Esta acción cierra el ciclo operativo del pedido y genera el comprobante de cierre.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <XMarkIcon className="size-4" />
          </button>
        </header>

        <div className="space-y-3.5 p-6">
          <div className="rounded-xl border border-gray-200/80 bg-gray-50 p-3.5 text-xs dark:border-gray-800 dark:bg-gray-950/50">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-ink-title dark:text-brand-400">
                {order.code}
              </span>
              <span className="font-bold tabular-nums text-ink-body dark:text-white">
                {formatCOP(order.total)}
              </span>
            </div>
            <div className="mt-1 font-semibold text-ink-body dark:text-gray-100">
              {order.customerName}
            </div>
            <div className="mt-0.5 text-gray-500 dark:text-gray-400">
              {order.items.reduce((s, i) => s + i.quantity, 0)} productos ·{" "}
              {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·{" "}
              {order.paid ? "Pagado" : "Pago pendiente"}
            </div>
          </div>

          <div>
            <label
              htmlFor="deliver-recipient-name"
              className="block text-xs font-bold text-ink-body dark:text-gray-200"
            >
              Nombre de quien recibe
            </label>
            <input
              id="deliver-recipient-name"
              type="text"
              disabled={busy}
              maxLength={120}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder={order.customerName}
              className="mt-1.5 h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-ink-body outline-none transition-colors placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            />
          </div>

          {!order.paid && blockedUnpaidCash && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 p-3.5 text-xs font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300"
            >
              <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0" />
              <span>
                Este pedido tiene pago pendiente. Requiere permiso de caja otorgado por el administrador.
              </span>
            </div>
          )}

          {!order.paid && !blockedUnpaidCash && (
            <div className="space-y-3 rounded-xl border border-amber-200/90 bg-amber-50/70 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Este pedido figura como <strong>pendiente de pago</strong> ({PAYMENT_METHOD_LABELS[order.paymentMethod]}). Al confirmar la entrega se registrará el cobro.
                </span>
              </div>

              {!isCashOrCod && (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-body dark:text-gray-200">
                  <input
                    type="checkbox"
                    checked={registerCollection}
                    disabled={busy}
                    onChange={(e) => setRegisterCollection(e.target.checked)}
                    className="accent-brand-500"
                  />
                  <span>Especificar monto recibido en el comprobante</span>
                </label>
              )}

              {requiresAmount && (
                <div className="space-y-2">
                  <div>
                    <label
                      htmlFor="deliver-received-amount"
                      className="block text-xs font-bold text-ink-body dark:text-gray-200"
                    >
                      Monto recibido <span className="text-error-500">*</span>
                    </label>
                    <input
                      id="deliver-received-amount"
                      type="number"
                      min={0}
                      step={0.01}
                      disabled={busy}
                      value={receivedInput}
                      onChange={(e) => setReceivedInput(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-gray-300 bg-white px-3 font-mono text-xs text-ink-body outline-none transition-colors focus:border-brand-300 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                    />
                  </div>

                  {amountError ? (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-error-600 dark:text-error-400">
                      <ExclamationTriangleIcon className="size-4 shrink-0" />
                      <span>{amountError}</span>
                    </p>
                  ) : (
                    <div className="flex items-center justify-between rounded-lg bg-white/80 px-3 py-2 text-xs dark:bg-gray-900/70">
                      <span className="font-medium text-gray-600 dark:text-gray-300">
                        Cambio a devolver
                      </span>
                      <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatCOP(changeAmount)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-3.5 dark:border-gray-800">
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy || blockedUnpaidCash || Boolean(amountError)}
            onClick={handleConfirm}
          >
            {busy ? "Confirmando…" : "Confirmar entrega"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// ColumnFormModal (create or rename Kanban column)
// ---------------------------------------------------------------------------

const COLUMN_COLOR_SWATCHES = [
  "#0EA5E9",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#F97316",
  "#10B981",
  "#6366F1",
  "#EAB308",
  "#FF3F1A",
];

export interface ColumnFormModalProps {
  open: boolean;
  saving: boolean;
  mode: "create" | "rename";
  initialLabel?: string;
  initialColor?: string;
  onClose: () => void;
  onSubmit: (label: string, color: string) => Promise<{ ok: boolean; error?: string }>;
}

export function ColumnFormModal({
  open,
  saving,
  mode,
  initialLabel = "",
  initialColor = "#0EA5E9",
  onClose,
  onSubmit,
}: ColumnFormModalProps) {
  const [label, setLabel] = useState(initialLabel);
  const [color, setColor] = useState(initialColor);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLabel(initialLabel);
    setColor(initialColor || COLUMN_COLOR_SWATCHES[0]);
    setError(null);
  }, [open, initialLabel, initialColor, mode]);

  if (!open) return null;

  const title = mode === "create" ? "Nueva columna del tablero" : "Renombrar columna";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const res = await onSubmit(label.trim(), color);
    if (!res.ok) {
      setError(res.error ?? "No se pudo guardar la columna.");
      return;
    }
    onClose();
  };

  return (
    <Modal isOpen onClose={() => !saving && onClose()} label={title} className="w-[min(94vw,27rem)] overflow-hidden p-0">
      <form onSubmit={handleSubmit} className="flex flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/15">
              <SquaresPlusIcon className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink-title dark:text-white">{title}</h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {mode === "create"
                  ? "Agrega una columna visual sin cambiar las etapas de los pedidos."
                  : "Actualiza el nombre y el color para todo el equipo."}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <XMarkIcon className="size-4" />
          </button>
        </header>

        <fieldset disabled={saving} className="min-w-0 space-y-4 p-6">
          <div>
            <label
              htmlFor="kanban-column-label"
              className="block text-xs font-bold text-ink-body dark:text-gray-200"
            >
              Nombre de la columna
            </label>
            <input
              id="kanban-column-label"
              type="text"
              autoFocus
              maxLength={40}
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ej. Empacando, Control de calidad…"
              className="mt-1.5 h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-ink-body outline-none transition-colors placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-ink-body dark:text-gray-200">
              Color identificador
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLUMN_COLOR_SWATCHES.map((swatch) => {
                const selected = color === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`Color ${swatch}`}
                    aria-pressed={selected}
                    className={`size-7 rounded-full transition-transform cursor-pointer ${
                      selected ? "scale-110 ring-2 ring-gray-900 ring-offset-2 dark:ring-white dark:ring-offset-gray-900" : "hover:scale-105"
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="flex items-center gap-1.5 rounded-xl bg-error-50 px-3 py-2 text-xs font-medium text-error-600 dark:bg-error-500/15 dark:text-error-400">
              <ExclamationTriangleIcon className="size-4 shrink-0" />
              {error}
            </p>
          )}
        </fieldset>

        <footer className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-3.5 dark:border-gray-800">
          <Button variant="outline" size="sm" type="button" disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" size="sm" type="submit" disabled={saving}>
            {saving ? "Guardando…" : mode === "create" ? "Crear columna" : "Guardar cambios"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
