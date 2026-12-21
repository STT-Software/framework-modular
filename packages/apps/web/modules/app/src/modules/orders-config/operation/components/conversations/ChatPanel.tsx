import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { openSupportWidget } from "@/modules/workspace/public";
import { NectoLogo } from "@/brand/NectoLogo";
import {
  InboxIcon, IdentificationIcon, EllipsisHorizontalIcon, ChevronDownIcon,
  ClipboardDocumentListIcon, PlusIcon, PhoneIcon, StarIcon, ClipboardDocumentIcon, EnvelopeIcon,
  CheckCircleIcon, ArrowPathIcon, QuestionMarkCircleIcon,
} from "@heroicons/react/24/outline";
import { AiIcon } from "@/icons";
import {
  formatHour,
  CHANNEL_LABELS,
  LOCAL_MESSAGE_STATUS,
  getInitials,
  type Conversation,
  type ConversationMessage,
  type MessageTraceability,
} from "../../domain/conversationsDomain";
import {
  formatCOP,
  STAGE_LABELS,
  type Order,
} from "../../domain/order";
import type { ConversationsStore } from "../../stores/ConversationsStore";
import type { OrdersStore } from "../../stores/OrdersStore";
import { Modal } from "../Dialog";
import {
  BotIcon,
  ChannelIcon,
  HeadsetIcon,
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
      : "Asistente local de Necto",
    moduleTag: msg.orderId ? "Pedidos" : "Asistente local",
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
        <div className="conv-empty-logo mb-4 flex items-center justify-center [&_path[fill='#190088']]:dark:fill-white">
          <NectoLogo width={186} height={27} />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-[#190088] dark:text-white">
          Selecciona una conversación
        </h2>
        <p className="mt-3 max-w-sm text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Elige un contacto de la bandeja para leer y responder sus mensajes.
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

  return (
    <div className="relative z-10 mt-4 border-t border-zinc-300/70 pt-3 dark:border-gray-600">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={onViewOrder} className="font-semibold underline underline-offset-4">
          Ver pedido #{order.code}
        </button>
        <span className="tabular-nums">{formatCOP(order.total)}</span>
      </div>
      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
        {stageLabel}{order.stage !== "cancelled" && ` · ${order.paid ? "Pagado" : "Pendiente de pago"}`}
        {" · "}{order.items.length} {order.items.length === 1 ? "artículo" : "artículos"}
      </p>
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
    <div className="relative min-w-0 text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="conv-assignment"
        title={`${CHANNEL_LABELS[conversation.channel]} · Cambiar responsable de la conversación`}
        aria-label="Asignar conversación"
        aria-expanded={open}
      >
        <ChannelIcon channel={conversation.channel} className="size-3.5 shrink-0" />
        <span className="truncate">
          <span className="hidden lg:inline">{CHANNEL_LABELS[conversation.channel]} · </span>{conversation.status === "closed"
            ? "Resuelta"
            : conversation.attentionMode === "human"
              ? conversation.assignedOperatorName || "Atención humana"
              : store.channelConfig.masterAutoReply ? "Asistente local" : "Asistente pausado"}
        </span>
        <ChevronDownIcon className="size-3 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-2 w-64 max-w-[70vw] origin-top-left rounded-lg border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-800 dark:bg-gray-900">
          <div className="border-b border-gray-100 px-3 py-2 dark:border-gray-800">
            <p className="text-xs font-semibold text-gray-400">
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
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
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
                  <p className="text-xs text-gray-400">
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
            <p className="text-xs font-medium text-gray-400 dark:text-gray-500">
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
                    if (isMe) void store.takeOver(conversation.id);
                    else void store.assign(conversation.id, op.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                    selected
                      ? "bg-[#FF3F1A]/10 font-semibold text-[#FF3F1A] dark:bg-[#FF3F1A]/15 dark:text-[#FF7A59]"
                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#190088]/10 text-xs font-bold text-[#190088] dark:bg-[#97D6DF]/15 dark:text-[#97D6DF]">
                      {getInitials(op.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-white">
                        {op.name}
                        {isMe ? " (Tú)" : ""}
                      </p>
                      <p className="truncate text-xs text-gray-400">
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
  conversation, store, onCreateOrder,
}: {
  conversation: Conversation;
  store: ConversationsStore;
  currentOperatorId: string;
  currentOperatorName: string;
  onCreateOrder?: (conversation: Conversation) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const actions = [
    ...(onCreateOrder ? [{
      label: "Crear pedido", Icon: PlusIcon, run: () => onCreateOrder(conversation),
    }] : []),
    ...(conversation.status !== "closed" && conversation.attentionMode === "bot" ? [{
      label: "Tomar conversación", Icon: HeadsetIcon,
      run: () => store.takeOver(conversation.id),
    }] : []),
    {
      label: "Reactivar Bot en este chat", Icon: BotIcon,
      run: () => store.returnToBot(conversation.id),
    },
    {
      label: conversation.status === "closed" ? "Reabrir conversación" : "Cerrar conversación",
      Icon: conversation.status === "closed" ? ArrowPathIcon : CheckCircleIcon,
      run: () => conversation.status === "closed"
        ? store.reopenConversation(conversation.id)
        : store.closeConversation(conversation.id),
    },
    { label: "Marcar como no leído", Icon: EnvelopeIcon, run: () => store.markUnread(conversation.id) },
    {
      label: conversation.starred ? "Quitar de destacados" : "Marcar como destacada",
      Icon: StarIcon, run: () => store.toggleStar(conversation.id),
    },
    {
      label: copied ? "Teléfono copiado" : "Copiar teléfono", Icon: ClipboardDocumentIcon,
      run: async () => {
        try {
          await navigator.clipboard.writeText(conversation.contact.phone);
          setCopied(true);
        } catch { /* Clipboard access may be unavailable. */ }
      },
    },
    {
      label: "Llamar al contacto", Icon: PhoneIcon,
      run: () => { window.open('tel:' + conversation.contact.phone.replace(/[^\d+]/g, ""), "_self"); },
    },
    { label: "Soporte Necto", Icon: QuestionMarkCircleIcon, run: () => openSupportWidget("home") },
  ];

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button ref={triggerRef} type="button" onClick={() => setMenuOpen(!menuOpen)}
        className="conv-icon-button" aria-label="Más opciones de interacción"
        title="Más opciones de interacción" aria-expanded={menuOpen}>
        <EllipsisHorizontalIcon className="size-5" aria-hidden="true" />
      </button>
      {menuOpen && (
        <div className="conv-actions-menu" role="group" aria-label="Acciones de conversación">
          {actions.map(({ label, Icon, run }) => (
            <button key={label} type="button" onClick={() => { run(); setMenuOpen(false); triggerRef.current?.focus(); }}>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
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
    const allItems = conversation ? store.timelineOf(conversation.id) : [];
    const timeline = allItems.filter((item) => item.kind === "message");
    const activity = allItems.filter((item) => item.kind === "event");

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
      <div className="conv-chat-panel flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* A single quiet header keeps secondary actions on demand. */}
        {!hideHeader && (
          <header className="conv-chat-header">
            {onToggleInbox && (
              <button type="button" onClick={onToggleInbox} className="conv-icon-button"
                aria-label={inboxOpen ? "Ocultar panel de chats" : "Mostrar panel de chats"}
                title={inboxOpen ? "Ocultar panel de chats" : "Mostrar panel de chats"}
                aria-expanded={inboxOpen}>
                <InboxIcon className="size-5" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="conv-contact-name" title={conversation.contact.name}>{conversation.contact.name}</h2>
              <AssignmentDropdown conversation={conversation} store={store}
                currentOperatorId={currentOperatorId} currentOperatorName={currentOperatorName} operators={operators} />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onToggleInfo && (
                <button type="button" onClick={onToggleInfo} className="conv-icon-button"
                  aria-label={infoOpen ? "Ocultar panel de información" : "Mostrar panel de información"}
                  title={infoOpen ? "Ocultar panel de información" : "Mostrar panel de información"}
                  aria-expanded={infoOpen}>
                  <IdentificationIcon className="size-5" aria-hidden="true" />
                </button>
              )}
              <InteractionActions conversation={conversation} store={store} currentOperatorId={currentOperatorId}
                currentOperatorName={currentOperatorName} onCreateOrder={onCreateOrder} />
            </div>
          </header>
        )}

        {hideHeader && (
          <div className="conv-drawer-toolbar">
            <div className="min-w-0 flex-1">
              <AssignmentDropdown conversation={conversation} store={store}
                currentOperatorId={currentOperatorId} currentOperatorName={currentOperatorName} operators={operators} />
            </div>
            <button type="button" onClick={() => setActiveTab(activeTab === "orders" ? "conversation" : "orders")}
              className="conv-icon-button" aria-pressed={activeTab === "orders"}
              aria-label={activeTab === "orders" ? "Volver al chat" : "Historial de pedidos"}
              title={activeTab === "orders" ? "Volver al chat" : "Historial de pedidos"}>
              <ClipboardDocumentListIcon className="size-5" aria-hidden="true" />
            </button>
            <InteractionActions conversation={conversation} store={store}
              currentOperatorId={currentOperatorId} currentOperatorName={currentOperatorName} onCreateOrder={onCreateOrder} />
          </div>
        )}

        {activeTab === "conversation" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Message Canvas */}
            <div
              role="region"
              aria-label="Conversación"
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="conv-chat-canvas relative min-h-0 flex-1 overflow-y-auto"
            >
              {activity.length > 0 && (
                <details key={conversation.id} className="conv-activity">
                  <summary>Actividad del chat · {activity.length}</summary>
                  <ol>
                    {activity.map((event) => (
                      <li key={event.id}>
                        <p>{event.text}</p>
                        <time dateTime={event.createdAt}>{formatDay(event.createdAt)} · {formatHour(event.createdAt)}</time>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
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
                  // 2. Customer message
                  if (item.author === "customer") {
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-2.5 sm:gap-3"
                      >
                        <div className="conv-message conv-message-incoming">
                          <div className="conv-bubble">
                            <FormattedMessageText text={item.text} />
                          </div>
                          <div className="conv-message-meta">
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
                        <div className="conv-internal-note">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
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
                              <span>Nota interna</span>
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
                          <div className="text-base leading-relaxed text-amber-950 dark:text-amber-100">
                            <FormattedMessageText text={item.text} />
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // Local assistant message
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
                        <div className="conv-message conv-message-outgoing">
                          <div className="conv-bubble conv-bubble-ai relative [&_a]:relative [&_a]:z-10"
                            onClick={(event) => {
                              if (!(event.target as HTMLElement).closest("a, button")) setSelectedTrace({ message: item, traceability });
                            }}>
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
                          <div className="conv-message-meta">
                            <button type="button" onClick={() => setSelectedTrace({ message: item, traceability })}
                              className="inline-flex items-center gap-1 hover:underline"
                              title="Ver trazabilidad de este mensaje" aria-label="Ver trazabilidad de este mensaje">
                              <AiIcon className="size-3.5" aria-hidden="true" /> Reglas
                            </button>
                            <span>· {formatHour(item.createdAt)} · {LOCAL_MESSAGE_STATUS}</span>
                          </div>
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
                      <div className="conv-message conv-message-outgoing">
                        <div className="conv-bubble">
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
                        <p className="conv-message-meta">
                          {item.authorName || "Operador"} · {formatHour(item.createdAt)} · {LOCAL_MESSAGE_STATUS}
                        </p>
                      </div>

                    </div>
                  );
                }).flatMap((message, index) => {
                  const day = formatDay(visibleItems[index].createdAt);
                  if (index > 0 && day === formatDay(visibleItems[index - 1].createdAt)) return [message];
                  return [
                    <p key={`date-${visibleItems[index].id}`} className="conv-date text-center text-xs">{day}</p>,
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
                    className="pointer-events-auto rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-700 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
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

        {/* Local rule details */}
        <Modal
          isOpen={Boolean(selectedTrace)}
          onClose={() => setSelectedTrace(null)}
          label="Trazabilidad del asistente local"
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
                    Trazabilidad del asistente local
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Motor local de reglas ·{" "}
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
                    {selectedTrace.traceability.moduleTag === "Bot IA" ? "Asistente local" : selectedTrace.traceability.moduleTag}
                  </span>
                </div>

                <div className="space-y-1.5 py-1">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">
                      Puntuación de la regla local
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
