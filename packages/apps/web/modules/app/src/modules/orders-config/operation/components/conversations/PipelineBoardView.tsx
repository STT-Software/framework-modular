import { currentSuggestion } from "../../domain/assistance";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActiveFilters, AssistancePanel, FiltersPanel, LayoutPanel, Metrics } from "./PipelineManagement";
import { appointmentCount, appointmentTime, emptyFilters, openValue, pipelineFilter, pipelineMetrics } from "../../domain/pipeline";
import { useTick } from "@/hooks/useTick";
import { OpportunityDialog } from "./OpportunityDialog";
import { activeSale, displayTime, type Opportunity } from "../../domain/opportunity";
import { ChannelIcon } from "./ChannelAvatar";
import { observer } from "mobx-react-lite";
import {
  SparklesIcon,
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  AdjustmentsHorizontalIcon,
  ChatBubbleLeftRightIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  EllipsisHorizontalIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { cn } from "@/utils";
import {
  CHANNEL_LABELS,
  classifyIntention,
  derivePipelineStage,
  formatRelativeTime,
  getLastVisibleMessage,
  INTENTION_META,
  phonesMatch,
  stripHtmlTags,
  type Conversation,
  type ConversationIntention,
  type PipelineStageId,
  type PipelineStageMeta,
} from "../../domain/conversationsDomain";
import { formatCOP, STAGE_LABELS, type Order } from "../../domain/order";
import type { ConversationsStore } from "../../stores/ConversationsStore";
import type { OrdersStore } from "../../stores/OrdersStore";

export interface PipelineBoardViewProps {
  navigation?: ReactNode;
  isAdmin: boolean;
  store: ConversationsStore;
  ordersStore: OrdersStore;
  onOpenChatDrawer: (conversationId: string) => void;
  onOpenFullConsole: (conversationId: string) => void;
  onCreateOrder?: (conv: Conversation) => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function getLinkedOrders(conv: Conversation, orders: Order[]): Order[] {
  return orders
    .filter(
      (order) =>
        phonesMatch(order.customerPhone, conv.contact.phone) ||
        conv.messages.some((msg) => msg.orderId === order.id),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

interface PipelineEntry {
  conv: Conversation;
  linkedOrders: Order[];
  activeOrder?: Order;
  value?: number;
  controls: ReactNode;
  effectiveStage: PipelineStageId;
  isManualOverride: boolean;
  intention: ConversationIntention;
}

interface PipelineCardProps {
  entry: PipelineEntry;
  stageMeta: PipelineStageMeta;
  onOpenChatDrawer: (conversationId: string) => void;
  onOpenFullConsole: (conversationId: string) => void;
  onCreateOrder?: (conv: Conversation) => void;
  onDragStart: (e: React.DragEvent, convId: string) => void;
}

function PipelineCard({
  entry,
  stageMeta,
  onOpenChatDrawer,
  onOpenFullConsole,
  onCreateOrder,
  onDragStart,
}: PipelineCardProps) {
  const { conv, activeOrder, isManualOverride, intention } = entry;
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(conv.contact.phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const intentionMeta = INTENTION_META[intention];
  const lastMsg = getLastVisibleMessage(conv);
  const previewText = lastMsg ? stripHtmlTags(lastMsg.text) : "";
  const progressPct = activeOrder?.paid ? 100 : stageMeta.progress;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, conv.id)}
      onClick={() => onOpenChatDrawer(conv.id)}
      className="relative cursor-grab rounded-lg border border-zinc-200 bg-white p-4 hover:border-zinc-400 active:cursor-grabbing dark:border-gray-700 dark:bg-gray-900"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button type="button" onClick={(event) => { event.stopPropagation(); onOpenChatDrawer(conv.id); }}
            className="block max-w-full truncate rounded-sm text-left text-base font-semibold text-zinc-900 hover:underline dark:text-white">
            {conv.contact.name}
          </button>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <ChannelIcon channel={conv.channel} className="size-3.5 shrink-0" />
            {CHANNEL_LABELS[conv.channel]} · {formatRelativeTime(conv.lastActivityAt)}
          </p>
        </div>
        {/* 3-dot actions menu */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            aria-label={`Opciones para ${conv.contact.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
          >
            <EllipsisHorizontalIcon className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-8 z-30 w-48 rounded-xl border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-800 dark:bg-gray-900"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenChatDrawer(conv.id);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
              >
                <ChatBubbleLeftRightIcon className="h-4 w-4 text-gray-400" />
                Abrir chat lateral
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenFullConsole(conv.id);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
              >
                <ArrowTopRightOnSquareIcon className="h-4 w-4 text-gray-400" />
                Ir a consola completa
              </button>
              <button
                type="button"
                onClick={handleCopyPhone}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
              >
                {copiedPhone ? (
                  <CheckIcon className="h-4 w-4 text-emerald-500" />
                ) : (
                  <ClipboardDocumentIcon className="h-4 w-4 text-gray-400" />
                )}
                <span>{copiedPhone ? "¡Teléfono copiado!" : "Copiar teléfono"}</span>
              </button>
              {onCreateOrder && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onCreateOrder(conv);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
                >
                  <PlusCircleIcon className="h-4 w-4" />
                  Crear pedido
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Last message preview */}
      {previewText && (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-zinc-700 dark:text-gray-400">
          {previewText}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <span>{conv.needsAttention ? "Requiere asesor" : intentionMeta.label}</span>
        {conv.unreadCount > 0 && <span className="font-semibold text-necto dark:text-zinc-200">{conv.unreadCount} sin leer</span>}
      </div>
      {entry.controls}
      <details onClick={(event) => event.stopPropagation()} className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
        <summary className="w-fit cursor-pointer rounded-sm py-1 text-xs font-medium">Detalles comerciales</summary>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-zinc-200 pt-2 dark:border-gray-700">
          {activeOrder && <>
            <dt>Pedido</dt><dd>#{activeOrder.code} · {formatCOP(activeOrder.total)}</dd>
            <dt>Pago</dt><dd>{activeOrder.paid ? "Pagado" : "Pendiente"}</dd>
            <dt>Estado</dt><dd>{STAGE_LABELS[activeOrder.stage] ?? activeOrder.stage}</dd>
          </>}
          <dt>Intención</dt><dd>{intentionMeta.label}</dd>
          <dt>Avance</dt><dd>{progressPct}%{isManualOverride && " · Etapa manual"}</dd>
        </dl>
      </details>
    </div>
  );
}

interface PipelineColumnProps {
  stageMeta: PipelineStageMeta;
  entries: PipelineEntry[];
  columnValue: number;
  isDragOver: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onDragStart: (e: React.DragEvent, convId: string) => void;
  onOpenChatDrawer: (conversationId: string) => void;
  onOpenFullConsole: (conversationId: string) => void;
  onCreateOrder?: (conv: Conversation) => void;
}

function PipelineColumn({
  stageMeta,
  entries,
  columnValue,
  isDragOver,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragStart,
  onOpenChatDrawer,
  onOpenFullConsole,
  onCreateOrder,
}: PipelineColumnProps) {
  return (
    <section
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      aria-label={`Columna ${stageMeta.label}`}
      className={cn(
        "flex h-full min-h-64 min-w-[min(18rem,92%)] flex-1 flex-col rounded-lg border p-3 transition-all duration-150",
        isDragOver
          ? "border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/25"
          : "border-gray-200/80 bg-gray-50/80 dark:border-gray-800 dark:bg-white/[0.02]",
      )}
    >
      {/* Column header */}
      <header className="mb-3 shrink-0 px-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="pipeline-dot h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: stageMeta.color }}
            />
            <h3 className="truncate text-sm font-bold text-gray-900 dark:text-white">
              {stageMeta.label}
            </h3>
          </div>
          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gray-200/80 px-1.5 text-[11px] font-bold text-gray-700 dark:bg-white/10 dark:text-gray-200">
            {entries.length}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-gray-500 dark:text-gray-400">
            {stageMeta.progress}% avance
          </span>
          <span
            className={cn(
              "shrink-0 font-semibold",
              columnValue > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-gray-400 dark:text-gray-500",
            )}
          >
            {entries.length && entries.every(entry => entry.value === undefined) ? "Sin estimar" : formatCOP(columnValue)}
          </span>
        </div>
      </header>

      {/* Cards list */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
        {entries.map((entry) => (
          <PipelineCard
            key={entry.conv.id}
            entry={entry}
            stageMeta={stageMeta}
            onOpenChatDrawer={onOpenChatDrawer}
            onOpenFullConsole={onOpenFullConsole}
            onCreateOrder={onCreateOrder}
            onDragStart={onDragStart}
          />
        ))}

        {entries.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 py-10 text-center text-xs text-gray-400 dark:border-gray-800 dark:text-gray-500">
            <span>Sin conversaciones en esta etapa</span>
            <span className="mt-1 text-[11px] opacity-80">
              Arrastra una tarjeta aquí
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

export const PipelineBoardView = observer(
  ({
    navigation,
    isAdmin,
    store,
    ordersStore,
    onOpenChatDrawer,
    onOpenFullConsole,
    onCreateOrder,
  }: PipelineBoardViewProps) => {
    const now = useTick(30_000);
    const opportunityIds = store.conversations.map(thread => activeSale(thread)?.id).filter(Boolean).sort().join(",");
    useEffect(() => {
      const update = () => {
        if (!document.hidden && !store.saving) void store.loadAppointments();
      };
      void store.loadAppointments();
      const timer = setInterval(update, 60_000);
      document.addEventListener("visibilitychange", update);
      return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", update);
        store.clearAppointments();
      };
    }, [store, opportunityIds]);
    const [results, setResults] = useState(false);
    const board = useRef<HTMLDivElement>(null);
    const [focusId, focusEntry] = useState<string | null>(null);
    useEffect(() => {
      if (!focusId) return;
      const button = board.current?.querySelector<HTMLButtonElement>(`[data-follow-up="${CSS.escape(focusId)}"]`);
      button?.focus();
      button?.scrollIntoView({ block: "nearest", inline: "nearest" });
      focusEntry(null);
    }, [focusId]);
    const [notice, setNotice] = useState("");
    const refresh = () => {
      void store.load();
      void store.loadAppointments();
      void ordersStore.loadFromServer();
    };
    useEffect(() => {
      if (!notice) return;
      const timer = setTimeout(() => setNotice(""), 4000);
      return () => clearTimeout(timer);
    }, [notice]);
    const [selected, setSelected] = useState<{ id: string; saleId?: string } | null>(null);
    const current = selected && store.byId(selected.id);
    const [search, setSearch] = useState("");
    const [filters, setFilters] = useState(emptyFilters);
    const [panel, setPanel] = useState<"filters" | "layout" | "assistance" | null>(null);
    const automated = !!store.assistance.rules?.length;
    useEffect(() => {
      if (!automated || panel || selected) return;
      const timer = setInterval(() => {
        if (!document.hidden && !store.saving && !store.loading) void store.load();
      }, 30_000);
      return () => clearInterval(timer);
    }, [automated, store, panel, selected]);
    const [dragOverStage, setDragOverStage] = useState<PipelineStageId | null>(null);
    const matches = pipelineFilter(filters, store.timezone, now);
    const stages = store.stages;
    const visibleStages = stages.filter(stage => !filters.stages.length || filters.stages.includes(stage.id));
    const filterCount = Object.values(filters).filter(value => value.length > 0).length;
    const rows: { sale: Opportunity; order?: Order }[] = [];
    let projected = 0;
    const query = normalizeSearch(search);
    const queryDigits = search.replace(/\D/g, "");

    const byStage: Record<PipelineStageId, PipelineEntry[]> = {
      initial_contact: [],
      offer_sent: [],
      follow_up: [],
      closing: [],
      payment_validation: [],
    };

    const allOrders = ordersStore.orders;
    const closed: { thread: Conversation; sale: Opportunity }[] = [];
    const candidates = store.conversations.filter(thread => !activeSale(thread));
    const edit = (thread: Conversation, sale?: Opportunity) => setSelected({ id: thread.id, saleId: sale?.id });

    const nextVisits = new Map<string, string>();
    for (const item of store.appointments ?? []) {
      if (item.linked && !nextVisits.has(item.opportunityId)) nextVisits.set(item.opportunityId, appointmentTime(item));
    }
    for (const conv of store.conversations) {
      const sale = activeSale(conv);

      if (filters.channel && filters.channel !== conv.channel) continue;
      const linkedOrders = getLinkedOrders(conv, allOrders);
      const activeOrder = linkedOrders.find(item => item.id === sale?.orderId);
      const contactMatches = !query || normalizeSearch(conv.contact.name).includes(query) ||
        normalizeSearch(conv.contact.phone).includes(query) ||
        (queryDigits.length >= 3 && conv.contact.phone.replace(/\D/g, "").includes(queryDigits));
      // A search for an order must not include other cycles for the same phone.
      const found = (item?: Opportunity) => contactMatches || linkedOrders.some(order =>
        (!item || order.id === item.orderId) && normalizeSearch(order.code).includes(query.replace(/^#/, "")));

      for (const result of conv.opportunities ?? []) {
        if (result.outcome !== "open" && found(result) && matches(conv.channel, result.stage, result)) {
          closed.push({ thread: conv, sale: result });
          rows.push({ sale: result });
        }
      }
      if (!sale && conv.opportunities?.length) continue;
      const effectiveStage = sale?.stage ?? store.effectivePipelineStage(conv, linkedOrders);
      if (!effectiveStage || !found(sale) || !matches(conv.channel, effectiveStage, sale)) continue;
      if (sale) rows.push({ sale, order: activeOrder });
      else projected++;
      const value = sale && openValue(sale, activeOrder);
      const isManualOverride = sale?.manual ?? effectiveStage !== derivePipelineStage(conv, linkedOrders);
      const task = sale?.nextAction;
      const overdue = task && Date.parse(task.dueAt) < now;
      const controls = <div className="op-summary" onClick={event => event.stopPropagation()}>
        <strong>{(sale ? sale.owner?.name : conv.assignedOperatorName) ?? "Sin asignar"}</strong>
        {sale && <span>{value === undefined ? "Sin estimar" :
          (activeOrder && activeOrder.stage !== "cancelled" ? "Pedido · " : "Estimación · ") + formatCOP(value)}</span>}
        {sale && nextVisits.has(sale.id) && <span>Próxima cita · {nextVisits.get(sale.id)}</span>}
        {task ? <>
          <span>{task.text}</span>
          <span className={overdue ? "op-overdue" : ""}>{overdue ? "Vencida · " : ""}{displayTime(task.dueAt, store.timezone)}</span>
        </> : <span>Sin próxima acción</span>}
        {conv.status === "closed" && <span>Chat cerrado</span>}
        {sale?.orderId && (!activeOrder || activeOrder.stage === "cancelled") && <span className="op-overdue">Revisar pedido</span>}
        {sale?.manual && <span>Etapa fijada</span>}
        {store.assistance.enabled && sale?.assistancePaused && <span>Asistencia en pausa</span>}
        {sale && currentSuggestion(conv, sale, store.assistance) && <strong>Sugerencia por revisar</strong>}
        <button type="button" data-follow-up={conv.id} onClick={() => edit(conv, sale)}>
          {sale ? "Gestionar oportunidad" : "Abrir oportunidad"}
        </button>
      </div>;
      const intention = classifyIntention(conv, linkedOrders);

      byStage[effectiveStage].push({
        conv,
        linkedOrders,
        activeOrder,
        value,
        controls,
        effectiveStage,
        isManualOverride,
        intention,
      });
    }

    for (const stage of stages) {
      byStage[stage.id].sort((a, b) =>
        b.conv.lastActivityAt.localeCompare(a.conv.lastActivityAt),
      );
    }

    const stats = pipelineMetrics(rows, now);
    const visible = new Set(rows.filter(row => row.sale.outcome === "open").map(row => row.sale.id));
    const visits = appointmentCount(store.appointments, visible);
    closed.sort((a, b) => (b.sale.resolvedAt ?? "").localeCompare(a.sale.resolvedAt ?? ""));

    const handleDragStart = (e: React.DragEvent, convId: string) => {
      e.dataTransfer.setData("text/plain", convId);
      e.dataTransfer.effectAllowed = "move";
    };

    const handleDropOnStage = (
      e: React.DragEvent,
      targetStage: PipelineStageId,
    ) => {
      e.preventDefault();
      setDragOverStage(null);
      const convId = e.dataTransfer.getData("text/plain");
      if (!convId) return;

      const conv = store.byId(convId);
      if (!conv) return;

      const sale = activeSale(conv);
      if (store.saving || (!sale && conv.opportunities?.length)) return;
      void store.changeOpportunity(conv.id, {
        operationId: crypto.randomUUID(), expectedVersion: conv.version,
        ...(sale ? { action: "move", opportunityId: sale.id, stage: targetStage } : { action: "open", stage: targetStage }),
      }).then(result => {
        if (result.ok) {
          focusEntry(conv.id);
          setNotice("Etapa actualizada");
        }
      });
    };

    const clearFilters = () => {
      setFilters(emptyFilters);
      setSearch("");
    };

    return (
      <div ref={board} className="conv-pipeline flex h-full min-h-0 min-w-0 flex-1 flex-col gap-4">
        {/* Top Toolbar */}
        <div className="conv-pipeline-toolbar"
          role="group" aria-label="Controles de seguimiento">
          {navigation}
          {/* Search and stage filter share the view navigation row. */}
          <div className="conv-pipeline-filters">
            {/* Search input */}
            <div className="conv-pipeline-search relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar nombre, teléfono o #pedido..."
                aria-label="Buscar en el embudo comercial"
                className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-8 text-sm text-gray-900 placeholder-gray-400 transition-colors focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white dark:placeholder-gray-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  <XMarkIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button type="button" className="pipeline-tool" onClick={() => setPanel("filters")}>
              <FunnelIcon className="size-4" />Filtros{filterCount ? ` (${filterCount})` : ""}
            </button>
            {!filterCount && search && <button type="button" aria-label="Limpiar filtros" title="Limpiar filtros"
              className="pipeline-tool" onClick={clearFilters}><ArrowPathIcon className="size-4" /></button>}
            {isAdmin && <button type="button" className="pipeline-tool" onClick={() => setPanel("assistance")}>
              <SparklesIcon className="size-4" />Asistencia</button>}
            {isAdmin && <button type="button" className="pipeline-tool" onClick={() => setPanel("layout")}>
              <AdjustmentsHorizontalIcon className="size-4" />Etapas</button>}
          </div>
        </div>
        {panel === "assistance" && isAdmin && <AssistancePanel store={store} close={() => setPanel(null)} />}
        {panel === "filters" && <FiltersPanel store={store} filters={filters} close={() => setPanel(null)}
          apply={next => { setFilters(next); setPanel(null); }} />}
        {panel === "layout" && isAdmin && <LayoutPanel store={store} close={() => setPanel(null)}
          done={() => { setNotice("Etapas publicadas"); setPanel(null); }} />}
        {filterCount > 0 && <ActiveFilters store={store} filters={filters} clear={clearFilters} />}
        <Metrics visits={visits} agendaError={store.appointmentError} stats={stats} filters={filters} projected={projected} />
        <div className="op-tabs" role="group" aria-label="Oportunidades">
          <button type="button" aria-pressed={!results} onClick={() => setResults(false)}>Abiertas</button>
          <button type="button" aria-pressed={results} onClick={() => setResults(true)}>Resultados ({closed.length})</button>
          <button type="button" disabled={store.loading || store.saving} onClick={refresh}>Actualizar</button>
          {!!candidates.length && <select aria-label="Nueva oportunidad para" value="" onChange={event => {
            const thread = store.byId(event.target.value);
            if (thread) edit(thread);
          }}>
            <option value="">+ Nueva oportunidad</option>
            {candidates.map(thread => <option key={thread.id} value={thread.id}>
              {thread.contact.name} · {CHANNEL_LABELS[thread.channel]} · {thread.contact.phone}
            </option>)}
          </select>}
          <span role="status" className="text-sm text-gray-600 dark:text-gray-300">{notice}</span>
        </div>
        {selected && current && <OpportunityDialog key={current.id} thread={current} saleId={selected.saleId}
          store={store} orders={allOrders} isAdmin={isAdmin} onRefresh={refresh}
          onDismiss={action => {
            setSelected(null);
            if (!action) return;
            const resolved = action === "won" || action === "lost";
            setResults(resolved);
            if (action === "open" || action === "correct") clearFilters();
            if (["move", "automatic", "acceptSuggestion", "correctSuggestion"].includes(action)) setFilters({ ...filters, stages: [] });
            focusEntry(resolved ? selected.saleId! : current.id);
            setNotice(resolved ? "Resultado guardado" : "Seguimiento actualizado");
          }} />}
        {results ? <div className="min-h-0 flex-1 overflow-y-auto">
          {!closed.length && <p className="p-6 text-center text-sm text-gray-500 dark:text-gray-300">Sin resultados para esta búsqueda.</p>}
          {closed.map(({ thread, sale }) => <button key={sale.id} data-follow-up={sale.id} type="button" onClick={() => edit(thread, sale)}
            className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 p-4 text-left text-sm text-gray-800 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-100 dark:hover:bg-gray-800">
            <strong>{thread.contact.name} · {sale.outcome === "won" ? "Ganada" : "Perdida"}</strong>
            {sale.outcome === "won" && !allOrders.some(order => order.id === sale.orderId && order.paid && order.stage !== "cancelled")
              && <span className="op-overdue">Revisar pago y pedido</span>}
            <span>{stages.find(stage => stage.id === sale.stage)?.label}</span>
            <span>{sale.owner?.name ?? "Sin asignar"} · {displayTime(sale.resolvedAt!, store.timezone)}</span>
            <span className="font-semibold text-brand-600 dark:text-brand-300">Ver historial</span>
          </button>)}
        </div> : <>
        {/* 5-Column Kanban Board */}
        <div className="flex min-h-0 flex-1 gap-3.5 overflow-x-auto pb-2">
          {visibleStages.map((stage) => (
            <PipelineColumn
              key={stage.id}
              stageMeta={stage}
              entries={byStage[stage.id]}
              columnValue={byStage[stage.id].reduce((sum, entry) => sum + (entry.value ?? 0), 0)}
              isDragOver={dragOverStage === stage.id}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverStage !== stage.id) {
                  setDragOverStage(stage.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverStage === stage.id) {
                  setDragOverStage(null);
                }
              }}
              onDrop={(e) => handleDropOnStage(e, stage.id)}
              onDragStart={handleDragStart}
              onOpenChatDrawer={onOpenChatDrawer}
              onOpenFullConsole={onOpenFullConsole}
              onCreateOrder={onCreateOrder}
            />
          ))}
        </div>

        <p className="shrink-0 px-1 text-[11px] text-gray-400 dark:text-gray-500">
          Arrastra una tarjeta o abre su seguimiento para moverla. Cerrar el chat conserva la oportunidad.
        </p>
        </>}
      </div>
    );
  },
);
