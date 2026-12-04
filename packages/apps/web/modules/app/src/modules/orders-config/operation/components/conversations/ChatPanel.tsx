import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { openSupportWidget } from "@/modules/workspace/public";
import { NectoLogo } from "@/brand/NectoLogo";
import { InboxIcon, IdentificationIcon } from "@heroicons/react/24/outline";
import { AiIcon } from "@/icons";
import {
  formatHour,
  CHANNEL_LABELS,
  getInitials,
  type Conversation,
  type ConversationMessage,
  type MessageTraceability,
} from "../../domain/conversationsDomain";
import {
  formatCOP,
  STAGE_COLORS,
  STAGE_LABELS,
  type Order,
} from "../../domain/order";
import type { ConversationsStore } from "../../stores/ConversationsStore";
import type { OrdersStore } from "../../stores/OrdersStore";
import { Modal } from "../Dialog";
import {
  BotIcon,
  ChannelAvatar,
  HeadsetIcon,
  UserPlusIcon,
} from "./ChannelAvatar";
import { ConversationOrders } from "./ConversationOrders";
import { FormattedMessageText } from "./FormattedMessageText";

export interface ChatPanelProps {
  conversationId: string | null;
  store: ConversationsStore;
  ordersStore: OrdersStore;
  businessName: string;
  currentOperatorId: string;
  currentOperatorName: string;
  canCollectCash?: boolean;
  operators: Array<{ id: string; name: string; email?: string }>;
  hideHeader?: boolean;
  inboxOpen?: boolean;
  infoOpen?: boolean;
  onToggleInbox?: () => void;
  onShowOrders?: () => void;
  onToggleInfo?: () => void;
  onCreateOrder?: (conv: Conversation) => void;
  onOpenOrderDetail?: (order: Order) => void;
  onOpenInOrders?: (orderId: string) => void;
}

type ChatViewTab = "conversation" | "orders";

function getScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}

function getFallbackTraceability(msg: ConversationMessage): MessageTraceability {
  if (msg.traceability) return msg.traceability;
  return {
    flow: msg.orderId
      ? "Seguimiento y gestión de pedido"
      : "Asistente conversacional Necto IA",
    moduleTag: msg.orderId ? "Pedidos" : "Bot IA",
    suggestedAction: msg.orderId
      ? "Revisar estado del pedido vinculado"
      : "Continuar atención o escalar a asesor",
    confidence: 0.9,
    ...(msg.orderId ? { orderId: msg.orderId } : {}),
  };
}

// ---------------------------------------------------------------------------
// Empty conversation state (StockFlow ConversacionVacia)
// ---------------------------------------------------------------------------

function EmptyConversationCanvas() {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden bg-zinc-50 font-sans transition-colors dark:bg-[#0E131F]/90">
      <div className="z-10 my-auto flex flex-col items-center justify-center px-4 py-8 text-center">
        <div className="mb-4 flex items-center justify-center [&_path[fill='#190088']]:dark:fill-white">
          <NectoLogo width={186} height={27} />
        </div>
        <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white/90 sm:text-xl">
          Selecciona una conversación
        </h2>
        <p className="mt-1.5 max-w-sm text-xs text-gray-500 dark:text-gray-400">
          Elige un chat de la bandeja izquierda para responder mensajes, revisar
          pedidos o tomar el control del Bot IA.
        </p>
      </div>

    </div>
  );
}

// ---------------------------------------------------------------------------
// Embedded Interactive Order Card (inside Bot / Agent bubbles)
// ---------------------------------------------------------------------------

function EmbeddedOrderCard({
  order,
  onViewOrder,
}: {
  order: Order;
  ordersStore: OrdersStore;
  onViewOrder: () => void;
}) {
  const stageLabel = STAGE_LABELS[order.stage] ?? order.stage;
  const stageColor = STAGE_COLORS[order.stage] ?? "#64748B";

  return (
    <div className="relative z-10 mt-3 w-full rounded-xl border border-white/20 bg-white/95 p-3 text-gray-800 shadow-xs dark:border-gray-700 dark:bg-gray-900/95 dark:text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-bold tabular-nums text-gray-900 dark:text-white">
            #{order.code}
          </span>
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
            style={{ backgroundColor: stageColor }}
          >
            {stageLabel}
          </span>
          {order.stage !== "cancelled" && (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                order.paid
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
              }`}
            >
              {order.paid ? "Pagado" : "Pendiente"}
            </span>
          )}
        </div>
        <span className="text-xs font-bold tabular-nums text-gray-900 dark:text-white">
          {formatCOP(order.total)}
        </span>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-gray-100 pt-2 dark:border-gray-800">
        <span className="text-[11px] text-gray-500 dark:text-gray-400">
          {order.items.length}{" "}
          {order.items.length === 1 ? "artículo" : "artículos"}
        </span>
        <button
          type="button"
          onClick={onViewOrder}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-[#FF3F1A] transition-colors hover:text-[#d93212] dark:text-[#FF7A59] cursor-pointer"
        >
          <span>Ver pedido</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Assignment Dropdown (SelectorAsignacion)
// ---------------------------------------------------------------------------

function AssignmentDropdown({
  conversation,
  store,
  currentOperatorId,
  currentOperatorName,
  operators,
}: {
  conversation: Conversation;
  store: ConversationsStore;
  currentOperatorId: string;
  currentOperatorName: string;
  canCollectCash?: boolean;
  operators: Array<{ id: string; name: string; email?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const operatorList = (() => {
    const map = new Map<string, { id: string; name: string; email?: string }>();
    if (currentOperatorId) {
      map.set(currentOperatorId, {
        id: currentOperatorId,
        name: currentOperatorName || "Operador actual",
      });
    }
    for (const op of operators) {
      map.set(op.id, op);
    }
    return Array.from(map.values());
  })();

  const isHumanAssigned = Boolean(
    conversation.assignedOperatorId && conversation.attentionMode === "human",
  );

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-xs transition-all cursor-pointer ${
          isHumanAssigned
            ? "border-[#97D6DF]/50 bg-[#97D6DF]/20 text-[#190088] hover:bg-[#97D6DF]/30 dark:border-[#190088]/60 dark:bg-[#190088]/40 dark:text-[#97D6DF]"
            : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
        }`}
        title="Asignar conversación a un operador o al Bot"
        aria-expanded={open}
      >
        {isHumanAssigned ? (
          <HeadsetIcon className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <UserPlusIcon className="h-3.5 w-3.5 shrink-0 text-gray-500 dark:text-gray-400" />
        )}
        <span className="hidden max-w-[110px] truncate 2xl:inline">
          {isHumanAssigned
            ? conversation.assignedOperatorName || "Asignado"
            : "Asignar conversación"}
        </span>
        <svg
          className={`h-3.5 w-3.5 text-gray-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-2 w-60 max-w-[75vw] origin-top-left rounded-2xl border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-800 dark:bg-gray-900">
          <div className="border-b border-gray-100 px-3 py-2 dark:border-gray-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Asignación de atención
            </p>
          </div>

          <div className="py-1">
            <button
              type="button"
              onClick={() => {
                store.assign(conversation.id, null);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                !isHumanAssigned
                  ? "bg-[#97D6DF]/20 font-semibold text-[#190088] dark:bg-[#190088]/40 dark:text-[#97D6DF]"
                  : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#97D6DF]/30 text-[#190088] dark:bg-[#190088]/60 dark:text-[#97D6DF]">
                  <BotIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">
                    Bot Inteligente
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Atención automática activa
                  </p>
                </div>
              </div>
              {!isHumanAssigned && (
                <span className="text-xs font-bold text-[#FF3F1A]">✓</span>
              )}
            </button>
          </div>

          <div className="my-1 border-t border-gray-100 dark:border-gray-800" />

          <div className="px-3 py-1">
            <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
              Operadores del equipo ({operatorList.length})
            </p>
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {operatorList.map((op) => {
              const selected =
                isHumanAssigned && conversation.assignedOperatorId === op.id;
              const isMe = op.id === currentOperatorId;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    store.assign(conversation.id, op.id, op.name);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? "bg-[#FF3F1A]/10 font-semibold text-[#FF3F1A] dark:bg-[#FF3F1A]/15 dark:text-[#FF7A59]"
                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#190088]/10 text-[11px] font-bold text-[#190088] dark:bg-[#97D6DF]/15 dark:text-[#97D6DF]">
                      {getInitials(op.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-white">
                        {op.name}
                        {isMe ? " (Tú)" : ""}
                      </p>
                      <p className="truncate text-[10px] text-gray-400">
                        {op.email || "Asesor de pedidos"}
                      </p>
                    </div>
                  </div>
                  {selected && (
                    <span className="shrink-0 text-xs font-bold text-[#FF3F1A]">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Interaction Options (OpcionesInteraccion)
// ---------------------------------------------------------------------------

function InteractionActions({
  conversation,
  store,
  currentOperatorName,
}: {
  conversation: Conversation;
  store: ConversationsStore;
  currentOperatorName: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const handleCall = () => {
    const cleanPhone = conversation.contact.phone.replace(/[^\d+]/g, "");
    window.open(`tel:${cleanPhone}`, "_self");
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(conversation.contact.phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      setMenuOpen(false);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex items-center gap-1" ref={menuRef}>
      {/* 3-dot Menu */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          title="Más opciones de interacción"
          aria-label="Más opciones de interacción"
          aria-expanded={menuOpen}
          className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            menuOpen
              ? "bg-gray-200 text-gray-900 dark:bg-gray-700 dark:text-white"
              : "text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="5" r="1" />
            <circle cx="12" cy="12" r="1" />
            <circle cx="12" cy="19" r="1" />
          </svg>
        </button>

        {menuOpen && (
          <div className="absolute right-0 z-50 mt-2 w-56 origin-top-right rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <button type="button" onClick={() => { setMenuOpen(false); openSupportWidget("home"); }}
              className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-gray-800">
              Soporte Necto
            </button>
            <button type="button" onClick={handleCall} className="block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-gray-800">
              Llamar al contacto
            </button>
            <button type="button" onClick={() => { store.toggleStar(conversation.id); setMenuOpen(false); }}
              className="block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-gray-800">
              {conversation.starred ? "Quitar de destacados" : "Marcar como destacada"}
            </button>
            <button
              type="button"
              onClick={handleCopyPhone}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800 cursor-pointer"
            >
              <svg
                className="h-3.5 w-3.5 text-gray-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>
                {copied ? "¡Teléfono copiado!" : "Copiar teléfono del contacto"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                store.markUnread(conversation.id);
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800 cursor-pointer"
            >
              <svg
                className="h-3.5 w-3.5 text-gray-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
              <span>Marcar como no leído</span>
            </button>

            <button
              type="button"
              onClick={() => {
                store.returnToBot(conversation.id);
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#190088] transition-colors hover:bg-[#190088]/5 dark:text-[#97D6DF] dark:hover:bg-[#190088]/30 cursor-pointer"
            >
              <BotIcon className="h-3.5 w-3.5" />
              <span>Reactivar Bot en este chat</span>
            </button>

            <div className="my-1 border-t border-gray-100 dark:border-gray-800" />

            {conversation.status === "closed" ? (
              <button
                type="button"
                onClick={() => {
                  store.reopenConversation(conversation.id);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30 cursor-pointer"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                <span>Reabrir conversación</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  store.closeConversation(conversation.id, currentOperatorName);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                </svg>
                <span>Cerrar conversación</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main ChatPanel Component
// ---------------------------------------------------------------------------

export const ChatPanel = observer(
  ({
    conversationId,
    store,
    ordersStore,
    businessName,
    currentOperatorId,
    currentOperatorName,
    canCollectCash: canCollectCashProp,
    operators,
    hideHeader = false,
    inboxOpen = true,
    infoOpen = false,
    onToggleInbox,
    onToggleInfo,
    onShowOrders,
    onCreateOrder,
    onOpenOrderDetail,
    onOpenInOrders,
  }: ChatPanelProps) => {
    const [activeTab, setActiveTab] = useState<ChatViewTab>("conversation");
    const showOrders = () => {
      if (onShowOrders) onShowOrders();
      else setActiveTab("orders");
    };
    const [messageLimit, setMessageLimit] = useState(25);
    const [showScrollBottom, setShowScrollBottom] = useState(false);
    const [selectedTrace, setSelectedTrace] = useState<{
      message: ConversationMessage;
      traceability: MessageTraceability;
    } | null>(null);

    const scrollContainerRef = useRef<HTMLDivElement>(null);


    const conversation = conversationId ? store.byId(conversationId) : undefined;
    const timeline = conversation ? store.timelineOf(conversation.id) : [];

    // Reset tab and pagination when switching conversations
    useEffect(() => {
      setActiveTab("conversation");
      setMessageLimit(25);
      setShowScrollBottom(false);
      setSelectedTrace(null);
    }, [conversationId]);

    // Auto-scroll to bottom on new message or conversation change
    useEffect(() => {
      if (activeTab !== "conversation") return;
      const canvas = scrollContainerRef.current;
      canvas?.scrollTo({ top: canvas.scrollHeight, behavior: getScrollBehavior() });
    }, [conversationId, timeline.length, activeTab]);

    if (!conversation) {
      return <EmptyConversationCanvas />;
    }

    const visibleItems = timeline.slice(-messageLimit);
    const formatDay = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { dateStyle: "long" });
    const hiddenCount = Math.max(0, timeline.length - messageLimit);

    const handleScroll = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollBottom(distanceFromBottom > 150);
    };

    const scrollToBottom = () => {
      const canvas = scrollContainerRef.current;
      canvas?.scrollTo({ top: canvas.scrollHeight, behavior: getScrollBehavior() });
    };

    const traceLinkedOrder = selectedTrace?.traceability.orderId
      ? ordersStore.byId(selectedTrace.traceability.orderId) ??
        ordersStore.byCode(selectedTrace.traceability.orderId)
      : undefined;

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white font-sans text-gray-800 dark:bg-gray-900 dark:text-white/90">
        {/* Sticky Header (hidden inside ChatDrawer) */}
        {!hideHeader && (
          <div className="@container sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-gray-200 bg-white px-2 py-2 dark:border-gray-800 dark:bg-gray-900 sm:px-5">
            <div className="flex min-w-[min(100%,13rem)] flex-1 items-center gap-2">
              {onToggleInbox && (
                <button
                  type="button"
                  onClick={onToggleInbox}
                  title={
                    inboxOpen
                      ? "Ocultar panel de chats"
                      : "Mostrar panel de chats"
                  }
                  aria-label={
                    inboxOpen
                      ? "Ocultar panel de chats"
                      : "Mostrar panel de chats"
                  }
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-all cursor-pointer ${
                    inboxOpen
                      ? "border-[#190088]/30 bg-[#190088]/10 text-[#190088] dark:border-[#97D6DF]/30 dark:bg-[#97D6DF]/15 dark:text-[#97D6DF]"
                      : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-800 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400 dark:hover:text-white"
                  }`}
                >
                  <InboxIcon className="size-4" aria-hidden="true" />
                </button>
              )}

              <ChannelAvatar
                name={conversation.contact.name}
                channel={conversation.channel}
                avatarColor={conversation.contact.avatarColor}
                size="sm"

              />

              <div className="min-w-0">
                <h4 className="truncate text-base font-semibold text-gray-900 dark:text-white">
                  {conversation.contact.name}
                </h4>
                <span className="block truncate text-xs text-gray-500 dark:text-gray-400" title={conversation.contact.phone}>
                  {CHANNEL_LABELS[conversation.channel]} · {conversation.status === "closed" ? "Resuelta" : conversation.attentionMode === "human" ? "Atención humana" : store.channelConfig.masterAutoReply ? "IA activa" : "IA pausada"}
                </span>
              </div>

              <div className="ml-1 hidden xl:block">
                <AssignmentDropdown
                  conversation={conversation}
                  store={store}
                  currentOperatorId={currentOperatorId}
                  currentOperatorName={currentOperatorName}
                  operators={operators}
                />
              </div>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <div className="xl:hidden">
                <AssignmentDropdown
                  conversation={conversation}
                  store={store}
                  currentOperatorId={currentOperatorId}
                  currentOperatorName={currentOperatorName}
                  operators={operators}
                />
              </div>

              {conversation.status !== "closed" && conversation.attentionMode === "bot" && (
                <button type="button" title="Tomar conversación" aria-label="Tomar conversación"
                  onClick={() => store.takeOver(conversation.id, currentOperatorId, currentOperatorName)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 px-2 text-xs dark:border-gray-700">
                  <HeadsetIcon className="size-4" /><span className="hidden 2xl:inline">Tomar conversación</span>
                </button>
              )}
              <InteractionActions
                conversation={conversation}
                store={store}
                currentOperatorName={currentOperatorName}
              />

              {onCreateOrder && (
                <button
                  type="button"
                  onClick={() => onCreateOrder(conversation)}
                  title="Crear un nuevo pedido para este contacto"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#cf1234] px-2.5 text-xs font-semibold text-white transition-all hover:bg-[#e5351a] active:scale-95 cursor-pointer"
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  >
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span className="hidden @[16rem]:inline">Crear pedido</span>
                </button>
              )}

              {onToggleInfo && (
                <button
                  type="button"
                  onClick={onToggleInfo}
                  title={
                    infoOpen
                      ? "Ocultar panel de información"
                      : "Mostrar panel de información"
                  }
                  aria-label={
                    infoOpen
                      ? "Ocultar panel de información"
                      : "Mostrar panel de información"
                  }
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                    infoOpen
                      ? "border-[#190088] bg-[#190088]/10 text-[#190088] dark:border-[#97D6DF]/40 dark:bg-[#97D6DF]/15 dark:text-[#97D6DF]"
                      : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  }`}
                >
                  <IdentificationIcon className="size-4" aria-hidden="true" />
                  <span className="hidden 2xl:inline">Información</span>
                </button>
              )}
            </div>
          </div>
        )}

        {hideHeader && (
          <button type="button" onClick={() => setActiveTab(activeTab === "orders" ? "conversation" : "orders")}
            className="border-b border-zinc-200 px-4 py-2 text-left text-xs font-medium dark:border-gray-700">
            {activeTab === "orders" ? "Volver al chat" : "Historial de pedidos"}
          </button>
        )}

        {/* Body: Conversation vs Orders History */}
        {activeTab === "conversation" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Bot / Human / Closed Status Banner */}
            {hideHeader && (conversation.status === "closed" ? (
              <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-2 border-b border-gray-200 bg-gray-100 px-4 py-2 text-center text-xs font-semibold text-gray-700 dark:border-gray-800 dark:bg-gray-800/80 dark:text-gray-300">
                <span>Conversación resuelta</span>
                <button
                  type="button"
                  onClick={() => store.reopenConversation(conversation.id)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#190088] px-2.5 py-0.5 text-[11px] font-bold text-white transition-colors hover:bg-[#190088]/90 cursor-pointer"
                >
                  Reabrir
                </button>
              </div>
            ) : conversation.attentionMode === "bot" ? (
              <div
                className={`flex w-full shrink-0 flex-wrap items-center justify-center gap-2 border-b px-4 py-2 text-center text-xs font-semibold ${
                  store.channelConfig.masterAutoReply
                    ? "border-[#97D6DF]/40 bg-[#97D6DF]/20 text-[#190088] dark:border-[#190088]/60 dark:bg-[#190088]/30 dark:text-[#97D6DF]"
                    : "border-amber-200/80 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"
                }`}
              >
                <BotIcon className="h-4 w-4 shrink-0" />
                <span>
                  {store.channelConfig.masterAutoReply
                    ? "El bot está activo · Responde automáticamente"
                    : "Bot pausado globalmente · Respuestas automáticas desactivadas"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    store.takeOver(
                      conversation.id,
                      currentOperatorId,
                      currentOperatorName,
                    )
                  }
                  className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FF3F1A] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-[#e5351a]"
                >
                  <HeadsetIcon className="h-3 w-3" />
                  <span>Tomar conversación</span>
                </button>
              </div>
            ) : (
              <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-2 border-b border-amber-200 bg-amber-100 px-4 py-2 text-center text-xs font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                <HeadsetIcon className="h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" />
                <span>
                  Atendido por{" "}
                  {conversation.assignedOperatorName || "un asesor humano"} ·{" "}
                  <span className="font-normal opacity-85">Bot pausado</span>
                </span>
                <button
                  type="button"
                  onClick={() => store.returnToBot(conversation.id)}
                  className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#FF3F1A] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-[#e5351a] cursor-pointer"
                >
                  <span>Reactivar bot</span>
                  <BotIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {/* Message Canvas */}
            <div
              role="region"
              aria-label="Conversación"
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="conv-chat-canvas relative flex-1 space-y-6 overflow-y-auto bg-[#fafafa] px-4 py-5 dark:bg-gray-950 sm:px-6 sm:py-6"
            >
              {hiddenCount > 0 && (
                <div className="flex justify-center py-1">
                  <button
                    type="button"
                    onClick={() => setMessageLimit((prev) => prev + 25)}
                    className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-semibold text-gray-700 shadow-xs transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 cursor-pointer"
                  >
                    ↑ Cargar {hiddenCount} mensajes anteriores
                  </button>
                </div>
              )}

              {timeline.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <p className="rounded-full bg-gray-200/80 px-4 py-1.5 text-center text-xs text-gray-500 dark:bg-white/10 dark:text-gray-400">
                    Esta conversación aún no tiene mensajes.
                  </p>
                </div>
              ) : (
                visibleItems.map((item) => {
                  // 1. System Event
                  if (item.kind === "event") {
                    return (
                      <div key={item.id} className="my-2 flex justify-center">
                        <span
                          className="px-2 py-1 text-center text-xs text-zinc-600 dark:text-zinc-400"
                          title={formatHour(item.createdAt)}
                        >
                          • {item.text} · {formatHour(item.createdAt)}
                        </span>
                      </div>
                    );
                  }

                  // 2. Customer message
                  if (item.author === "customer") {
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-2.5 sm:gap-3"
                      >
                        <div className="shrink-0">
                          <ChannelAvatar
                            name={conversation.contact.name}
                            channel={conversation.channel}
                            avatarColor={conversation.contact.avatarColor}
                            size="sm"
                          />
                        </div>
                        <div className="flex max-w-[84%] flex-col items-start sm:max-w-lg lg:max-w-xl">
                          <div className="w-fit max-w-full rounded-lg border border-zinc-200 bg-white dark:border-gray-700 dark:bg-gray-800 px-4 py-3 text-base leading-relaxed text-zinc-900 dark:text-gray-100">
                            <p className="mb-1 text-xs font-semibold text-zinc-600 dark:text-gray-300">
                              {item.authorName || conversation.contact.name}
                            </p>
                            <FormattedMessageText text={item.text} />
                          </div>
                          <div className="mt-1 pl-1 text-xs text-zinc-600 dark:text-zinc-400">
                            {formatHour(item.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // 3. Internal Team Note (centered amber card)
                  if (item.isInternalNote) {
                    return (
                      <div key={item.id} className="my-2 flex justify-center">
                        <div className="w-full max-w-xl rounded-xl border border-amber-300/80 bg-amber-50/95 p-3.5 shadow-xs dark:border-amber-500/30 dark:bg-amber-950/30">
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 pb-1 text-xs dark:border-amber-500/20">
                            <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
                              <svg
                                className="h-3.5 w-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <rect
                                  x="3"
                                  y="11"
                                  width="18"
                                  height="11"
                                  rx="2"
                                  ry="2"
                                />
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                              </svg>
                              <span>Nota interna del equipo</span>
                              {item.authorName && (
                                <span className="font-normal text-amber-800/80 dark:text-amber-300/80">
                                  · {item.authorName}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-normal text-amber-700/85 dark:text-amber-400/85">
                              Solo visible para operadores ·{" "}
                              {formatHour(item.createdAt)}
                            </span>
                          </div>
                          <div className="text-sm leading-relaxed text-amber-950 dark:text-amber-100">
                            <FormattedMessageText text={item.text} />
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // 4. Bot IA message
                  if (item.author === "bot") {
                    const traceability = getFallbackTraceability(item);
                    const linkedOrder = item.orderId
                      ? ordersStore.byId(item.orderId) ??
                        ordersStore.byCode(item.orderId)
                      : undefined;

                    return (
                      <div
                        key={item.id}
                        className="flex items-start justify-end gap-2.5 sm:gap-3"
                      >
                        <div className="flex max-w-[82%] flex-col items-end sm:max-w-lg lg:max-w-xl">
                          <div className="relative w-fit min-w-0 max-w-full rounded-lg [&_a]:relative [&_a]:z-10 bg-[#edeaf7] dark:bg-[#312b45] px-4 py-3 text-base leading-relaxed text-zinc-900 dark:text-gray-100">
                            <button type="button" onClick={() => setSelectedTrace({ message: item, traceability })}
                              title="Ver trazabilidad de este mensaje" className="after:absolute after:inset-0 mb-1 flex items-center gap-1.5 text-xs font-semibold hover:underline">
                              <AiIcon className="size-3.5" /> Necto IA
                            </button>
                            <FormattedMessageText text={item.text} />

                            {linkedOrder && (
                              <EmbeddedOrderCard
                                order={linkedOrder}
                                ordersStore={ordersStore}
                                onViewOrder={() => {
                                  if (onOpenOrderDetail) {
                                    onOpenOrderDetail(linkedOrder);
                                  } else {
                                    showOrders();
                                  }
                                }}
                              />
                            )}

                          </div>
                          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                            {formatHour(item.createdAt)}{item.read && " · Visto"}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  // 5. Human Operator message
                  const agentOrder = item.orderId
                    ? ordersStore.byId(item.orderId) ??
                      ordersStore.byCode(item.orderId)
                    : undefined;

                  return (
                    <div
                      key={item.id}
                      className="flex items-start justify-end gap-2.5 sm:gap-3"
                    >
                      <div className="flex max-w-[82%] flex-col items-end sm:max-w-lg lg:max-w-xl">
                        <div className="w-fit max-w-full rounded-lg bg-zinc-100 dark:bg-gray-800 px-4 py-3 text-left text-base leading-relaxed text-zinc-900 dark:text-gray-100">
                          <p className="mb-1 text-xs font-semibold">{item.authorName || "Operador"}</p>
                          <FormattedMessageText text={item.text} />

                          {agentOrder && (
                            <EmbeddedOrderCard
                              order={agentOrder}
                              ordersStore={ordersStore}
                              onViewOrder={() => {
                                if (onOpenOrderDetail) {
                                  onOpenOrderDetail(agentOrder);
                                } else {
                                  showOrders();
                                }
                              }}
                            />
                          )}
                        </div>
                        <p className="mt-1 pr-1 text-right text-xs text-zinc-600 dark:text-zinc-400">
                          {formatHour(item.createdAt)}
                        </p>
                      </div>

                    </div>
                  );
                }).flatMap((message, index) => {
                  const day = formatDay(visibleItems[index].createdAt);
                  if (index > 0 && day === formatDay(visibleItems[index - 1].createdAt)) return [message];
                  return [
                    <p key={`date-${visibleItems[index].id}`} className="text-center text-xs text-zinc-500 dark:text-zinc-400">{day}</p>,
                    message,
                  ];
                })
              )}



              {/* Floating Scroll-to-Bottom Pill */}
              {showScrollBottom && (
                <div className="pointer-events-none sticky bottom-12 z-20 flex justify-center">
                  <button
                    type="button"
                    onClick={scrollToBottom}
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#FF3F1A] px-4 py-1.5 text-xs font-semibold text-white shadow-lg transition-all hover:scale-105 hover:bg-[#e5351a] active:scale-95 cursor-pointer"
                  >
                    ↓ Nuevos mensajes
                  </button>
                </div>
              )}

            </div>
          </div>
        ) : (
          /* Context Tab: Historial de pedidos */
          <ConversationOrders conversation={conversation} store={store} ordersStore={ordersStore}
            currentOperatorName={currentOperatorName} businessName={businessName} canCollectCash={canCollectCashProp}
            onCreateOrder={onCreateOrder} onOpenOrderDetail={onOpenOrderDetail} onOpenInOrders={onOpenInOrders} />
        )}

        {/* AI Traceability Modal */}
        <Modal
          isOpen={Boolean(selectedTrace)}
          onClose={() => setSelectedTrace(null)}
          label="Trazabilidad de Inteligencia Artificial"
          className="max-w-md p-6 font-sans"
        >
          {selectedTrace && (
            <div>
              <div className="flex items-center gap-3 border-b border-gray-100 pb-3.5 dark:border-gray-800">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#190088]/10 text-[#190088] dark:bg-[#97D6DF]/15 dark:text-[#97D6DF]">
                  <AiIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Trazabilidad de Inteligencia Artificial
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Chatbot Necto ·{" "}
                    {formatHour(selectedTrace.message.createdAt)}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3.5 text-xs">
                {selectedTrace.message.wamid && (
                  <p className="break-all text-gray-500">ID del mensaje · {selectedTrace.message.wamid}</p>
                )}
                <div>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    Flujo de ejecución e intención
                  </span>
                  <p className="mt-1.5 rounded-lg border border-gray-200 bg-gray-50 p-2.5 leading-relaxed text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                    {selectedTrace.traceability.flow}
                  </p>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-gray-500 dark:text-gray-400">
                    Módulo de contexto
                  </span>
                  <span className="inline-flex items-center rounded-md border border-[#FF3F1A]/30 bg-[#FF3F1A]/10 px-2 py-0.5 text-xs font-semibold text-[#FF3F1A] dark:text-[#FF7A59]">
                    {selectedTrace.traceability.moduleTag}
                  </span>
                </div>

                <div className="space-y-1.5 py-1">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">
                      Confianza del modelo
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {Math.round(selectedTrace.traceability.confidence * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            Math.round(
                              selectedTrace.traceability.confidence * 100,
                            ),
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 py-1">
                  <span className="shrink-0 text-gray-500 dark:text-gray-400">
                    Acción sugerida
                  </span>
                  <span className="text-right font-semibold text-[#190088] dark:text-[#97D6DF]">
                    {selectedTrace.traceability.suggestedAction}
                  </span>
                </div>

                {traceLinkedOrder && (
                  <div className="flex items-center justify-between py-1">
                    <span className="text-gray-500 dark:text-gray-400">
                      Pedido vinculado
                    </span>
                    <span className="font-mono font-bold text-gray-900 dark:text-white">
                      #{traceLinkedOrder.code} ·{" "}
                      {formatCOP(traceLinkedOrder.total)}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-end gap-2 border-t border-gray-100 pt-3.5 dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTrace(null);
                    showOrders();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3F1A] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#e5351a] cursor-pointer"
                >
                  <span>Ver historial de pedidos</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTrace(null)}
                  className="rounded-lg border border-gray-200 px-3.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  },
);

export default ChatPanel;
