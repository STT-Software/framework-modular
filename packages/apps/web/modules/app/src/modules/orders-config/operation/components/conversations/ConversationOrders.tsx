import { paymentStatusLabel } from "../../domain/order";
import { useState } from "react";
import { observer } from "mobx-react-lite";
import { formatRelativeTime, phonesMatch, type Conversation } from "../../domain/conversationsDomain";
import { formatCOP, MODALITY_LABELS, STAGE_COLORS, STAGE_LABELS, type Order } from "../../domain/order";
import type { OrdersStore } from "../../stores/OrdersStore";
import type { ConversationsStore } from "../../stores/ConversationsStore";

export interface ConversationOrdersProps {
  conversation: Conversation;
  ordersStore: OrdersStore;
  store: ConversationsStore;
  businessName: string;
  currentOperatorName: string;
  canCollectCash?: boolean;
  onCreateOrder?: (conversation: Conversation) => void;
  onOpenOrderDetail?: (order: Order) => void;
  onOpenInOrders?: (orderId: string) => void;
}

export const ConversationOrders = observer(({
  conversation, ordersStore, store, currentOperatorName,
  canCollectCash: canCollectCashProp, onCreateOrder, onOpenOrderDetail, onOpenInOrders,
}: ConversationOrdersProps) => {
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const contactOrders = ordersStore.orders
    .filter(
      (order) =>
        phonesMatch(order.customerPhone, conversation.contact.phone) ||
        conversation.messages.some((msg) => msg.orderId === order.id),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const resolveStageLabel = (stage: string): string => {
    const col = ordersStore.columns.find((c) => c.id === stage);
    return col?.label ?? STAGE_LABELS[stage] ?? stage;
  };

  const resolveStageColor = (stage: string): string => {
    const col = ordersStore.columns.find((c) => c.id === stage);
    return col?.color ?? STAGE_COLORS[stage] ?? "#64748B";
  };

  const effectiveCanCollectCash =
    canCollectCashProp ??
    (ordersStore.isServerBacked ? ordersStore.actorCanCollectCash : true);

  const handleConfirmOrderPayment = async (order: Order) => {
    if (order.paid) return;
    if (!effectiveCanCollectCash) {
      setPaymentError("Requiere permiso de caja otorgado por el administrador.");
      return;
    }
    setPaymentError(null);
    const res = await ordersStore.recordPayment(order.id, currentOperatorName, { expectedVersion: order.version });
    if (!res.ok) {
      setPaymentError(res.error ?? "No se pudo confirmar el pago del pedido.");
      return;
    }
    store.notifyOrderEvent(res.order ?? order, "paid");
  };

  return (
    <>
      {paymentError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-b border-error-200 bg-error-50 px-4 py-2 text-xs font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300"
        >
          <span>{paymentError}</span>
          <button
            type="button"
            onClick={() => setPaymentError(null)}
            className="font-bold opacity-80 hover:opacity-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}
      <div
        role="region"
        aria-label="Historial de pedidos"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-3 dark:border-gray-800">
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-900 dark:text-white">
              Pedidos de {conversation.contact.name}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {contactOrders.length === 0
                ? "Sin pedidos registrados"
                : `${contactOrders.length} ${contactOrders.length === 1 ? "pedido" : "pedidos"} · el más reciente primero`}
            </p>
          </div>

          {onCreateOrder && (
            <button
              type="button"
              onClick={() => onCreateOrder(conversation)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3F1A] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#e5351a] cursor-pointer"
            >
              <span>+ Crear pedido</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {contactOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
              {conversation.contact.name} todavía no tiene pedidos asociados
              a este número ({conversation.contact.phone}).
            </div>
          ) : (
            <ul className="space-y-3">
              {contactOrders.map((order) => {
                const isCancelled = order.stage === "cancelled";
                const isTerminal =
                  order.stage === "cancelled" ||
                  order.stage === "delivered";
                const verifyingPayment = ordersStore.isVerifyingPayment(order.id);
                const needsPayment = !order.paid && !isTerminal;

                return (
                  <li
                    key={order.id}
                    className={`rounded-xl border p-3.5 transition-all ${
                      isCancelled
                        ? "border-gray-200/70 bg-gray-50/50 opacity-70 dark:border-gray-800/50 dark:bg-white/[0.01]"
                        : "border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-sm font-bold tabular-nums text-gray-900 dark:text-white">
                          #{order.code}
                        </span>

                        <span
                          className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                          style={{
                            backgroundColor: resolveStageColor(order.stage),
                          }}
                        >
                          {resolveStageLabel(order.stage)}
                        </span>

                        {!isCancelled && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              verifyingPayment
                                ? "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300"
                                : order.paid
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                            }`}
                          >
                            {verifyingPayment ? "Verificando pago" : paymentStatusLabel(order)}
                          </span>
                        )}

                        {order.urgent && !isTerminal && (
                          <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                            Urgente
                          </span>
                        )}
                      </div>

                      <span className="text-sm font-bold tabular-nums text-gray-900 dark:text-white">
                        {formatCOP(order.total)}
                      </span>
                    </div>

                    <p className="mt-2 truncate text-xs text-gray-600 dark:text-gray-300">
                      {order.items
                        .map((it) => `${it.quantity}× ${it.name}`)
                        .join(", ")}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2.5 dark:border-gray-800">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-400 dark:text-gray-500">
                        <span>{MODALITY_LABELS[order.modality]}</span>
                        <span>·</span>
                        <span>
                          {order.channel === "whatsapp"
                            ? "Entró por WhatsApp"
                            : "Creado por operador"}
                        </span>
                        <span>·</span>
                        <span>{formatRelativeTime(order.createdAt)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {needsPayment && (
                          <button
                            type="button"
                            disabled={!effectiveCanCollectCash}
                            title={
                              !effectiveCanCollectCash
                                ? "Requiere permiso de caja otorgado por el administrador."
                                : undefined
                            }
                            onClick={() => handleConfirmOrderPayment(order)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              effectiveCanCollectCash
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white cursor-pointer"
                                : "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500"
                            }`}
                          >
                            <span>{verifyingPayment ? "Verificar pago" : "✓ Confirmar pago"}</span>
                          </button>
                        )}

                        {onOpenOrderDetail && (
                          <button
                            type="button"
                            onClick={() => onOpenOrderDetail(order)}
                            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 cursor-pointer"
                          >
                            Ver detalle
                          </button>
                        )}

                        {onOpenInOrders && (
                          <button
                            type="button"
                            onClick={() => onOpenInOrders(order.id)}
                            className="rounded-lg border border-[#190088]/25 bg-[#190088]/5 px-2.5 py-1 text-[11px] font-semibold text-[#190088] transition-colors hover:bg-[#190088] hover:text-white dark:border-[#97D6DF]/30 dark:bg-[#97D6DF]/10 dark:text-[#97D6DF] dark:hover:bg-[#97D6DF] dark:hover:text-gray-900 cursor-pointer"
                          >
                            Abrir en Pedidos
                          </button>
                        )}
                      </div>
                    </div>
                    {needsPayment && !effectiveCanCollectCash && (
                      <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Requiere permiso de caja otorgado por el administrador.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </>
  );
});
