import { useState } from "react";
import { observer } from "mobx-react-lite";
import { Button } from "@/elements/ui/button";
import { toCents } from "../domain/money";
import { formatCOP, PAYMENT_METHOD_LABELS, type Order, type PaymentJournalEntry } from "../domain/order";
import type { OrdersStore } from "../stores/OrdersStore";
import { Modal } from "./Dialog";

export function cashActionLabel(order: Order) {
  if (order.cancellation?.refundStatus === "pending") return "Registrar reembolso";
  if (order.stage === "cancelled" || order.stage === "delivered") return null;
  return order.paid ? "Revertir cobro" : "Registrar cobro";
}

interface CashProps {
  order: Order;
  store: OrdersStore;
  operatorName: string;
  onClose: () => void;
  onSuccess: (updated: Order) => void;
}

export function OrderCashModal({ order, store, operatorName, onClose, onSuccess }: CashProps) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = cashActionLabel(order);
  if (!label) return null;
  const refund = order.cancellation?.refundStatus === "pending";
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await store.recordPayment(order.id, operatorName, {
        expectedVersion: order.version,
        action: refund ? "refund" : order.paid ? "reversal" : "charge",
        note: note.trim() || undefined,
      });
      if (!result.ok || !result.order) {
        setError(result.error ?? "No se pudo confirmar el movimiento.");
        return;
      }
      onSuccess(result.order);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} label={label} className="w-[min(94vw,28rem)] p-5">
      <h2 className="text-lg font-bold text-necto dark:text-white">{label} · {order.code}</h2>
      <p className="mt-1 break-words text-sm">{order.customerName} · {PAYMENT_METHOD_LABELS[order.paymentMethod]}</p>
      <p className="my-4 text-2xl font-bold tabular-nums">{formatCOP(order.total)}</p>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        {refund
          ? "Confirma solo si ya devolviste el importe completo al cliente. Este registro descuenta el dinero de Caja y no realiza una transferencia."
          : order.paid
            ? "Corrige un cobro registrado por error. El pedido volverá a estar pendiente de pago."
            : "Confirma que recibiste el importe completo. El cobro quedará registrado en Caja."}
      </p>
      {order.paid && (
        <label className="mt-4 block text-sm font-semibold">
          Motivo {refund ? "del reembolso" : "de la reversión"}
          <textarea required rows={3} maxLength={300} disabled={busy} value={note}
            onChange={event => setNote(event.target.value)}
            className="mt-1 block w-full rounded-xl border border-gray-300 bg-transparent px-3 py-2 font-normal dark:border-gray-600" />
        </label>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-error-600 dark:text-error-400">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={onClose}>Cerrar</Button>
        <Button size="sm" variant="primary" disabled={busy || (order.paid && !note.trim())} onClick={() => void submit()}>
          {busy ? "Registrando…" : label}
        </Button>
      </div>
    </Modal>
  );
}

export function CashHistory({ entries }: { entries: PaymentJournalEntry[] }) {
  if (!entries.length) return null;
  const complete = entries.every(entry => !entry.originalReference ||
    entries.some(receipt => receipt.reference === entry.originalReference));
  const net = entries.reduce((sum, entry) =>
    sum + (entry.direction === "in" ? 1 : -1) * toCents(entry.netAmount), 0);
  return (
    <section className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-700">
      <h3 className="flex flex-wrap justify-between gap-1 font-bold">
        <span>Movimientos de Caja</span><span>{complete ? `Neto ${formatCOP(net / 100)}` : "Actualiza para ver el neto"}</span>
      </h3>
      {entries.map(entry => (
        <div key={entry.id} className="mt-3 border-t border-gray-100 pt-2 text-xs dark:border-gray-700">
          <div className="flex flex-wrap justify-between gap-1 font-semibold">
            <span>
              {entry.direction === "out" ? entry.outflow === "refund" ? "Reembolso" : "Reversión"
                : entry.netAmount === 0 ? "Cierre" : "Cobro"} · {entry.reference}
            </span>
            <span>{entry.direction === "out" ? "−" : ""}{formatCOP(entry.netAmount)}</span>
          </div>
          <p className="mt-1 text-gray-500 dark:text-gray-400">
            {entry.actorName} · {new Date(entry.createdAt).toLocaleString("es-CO")}
            {entry.originalReference && ` · Cobro original ${entry.originalReference}`}
          </p>
          {entry.reason && <p className="mt-1 break-words">{entry.reason}</p>}
        </div>
      ))}
    </section>
  );
}

export const RefundQueue = observer(function RefundQueue({ store, onSelect }: {
  store: OrdersStore;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const pending = store.orders.filter(order => order.cancellation?.refundStatus === "pending");
  if (!pending.length && !open) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Reembolsos pendientes ({pending.length})
      </Button>
      <Modal isOpen={open} label="Reembolsos pendientes" onClose={() => setOpen(false)} className="p-5">
        <h2 className="mb-3 text-lg font-bold">Reembolsos pendientes</h2>
        {!pending.length && <p>Todos los reembolsos están registrados.</p>}
        {pending.map(order => (
          <button type="button" key={order.id} onClick={() => { setOpen(false); onSelect(order.id); }}
            className="flex w-full cursor-pointer flex-wrap justify-between gap-2 border-t border-gray-200 py-3 text-left text-sm hover:text-brand-500 dark:border-gray-700">
            <span className="break-words">{order.code} · {order.customerName}</span>
            <strong>{formatCOP(order.total)}</strong>
          </button>
        ))}
        <div className="mt-4 flex justify-end">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cerrar</Button>
        </div>
      </Modal>
    </>
  );
});
