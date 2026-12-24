import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { useSearchParams } from "react-router";
import {
  InboxIcon,
  Cog6ToothIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import { ConversationOrders } from "../components/conversations/ConversationOrders";
import { PageMeta } from "@/shell/meta";
import type { CatalogProduct } from "../domain/catalogDomain";
import { CHANNEL_LABELS, LOCAL_MESSAGE_NOTICE, type Conversation, type ConversationChannel, type ConversationViewTab } from "../domain/conversationsDomain";
import type { Order } from "../domain/order";
import type { ConversationsStore } from "../stores/ConversationsStore";
import type { OrdersStore } from "../stores/OrdersStore";
import { InboxList } from "../components/conversations/InboxList";
import { ChatPanel } from "../components/conversations/ChatPanel";
import { ChatComposer } from "../components/conversations/ChatComposer";
import { OrderContextPanel } from "../components/conversations/OrderContextPanel";
import { ChatDrawer } from "../components/conversations/ChatDrawer";
import { PipelineBoardView } from "../components/conversations/PipelineBoardView";
import { ChannelConfigView } from "../components/conversations/ChannelConfigView";

export interface ConversationsPageProps {
  isAdmin: boolean;
  store: ConversationsStore;
  ordersStore: OrdersStore;
  catalogProducts: CatalogProduct[];
  businessName: string;
  currentOperatorId: string;
  currentOperatorName: string;
  canCollectCash?: boolean;
  operators: Array<{ id: string; name: string; email?: string }>;
  initialConversationId?: string;
  onSelectRouteId?: (id: string | undefined) => void;
  onCreateOrderForContact?: (conv: Conversation) => void;
  onOpenOrderDetail?: (order: Order) => void;
  onOpenInOrders?: (orderId: string) => void;
}

const VIEW_TABS: Array<{
  id: ConversationViewTab;
  label: string;
  query: string;
  Icon: typeof InboxIcon;
}> = [
  { id: "chats", label: "Bandeja", query: "chats", Icon: InboxIcon },
  { id: "pipeline", label: "Seguimiento", query: "seguimiento", Icon: ViewColumnsIcon },
  { id: "config", label: "Configuración", query: "config", Icon: Cog6ToothIcon },
];

function parseViewParam(raw: string | null): ConversationViewTab {
  if (raw === "seguimiento" || raw === "pipeline") return "pipeline";
  if (raw === "config" || raw === "configuracion") return "config";
  return "chats";
}

export const ConversationsPage = observer(({
  isAdmin,
  store,
  ordersStore,
  catalogProducts,
  businessName,
  currentOperatorId,
  currentOperatorName,
  canCollectCash,
  operators,
  initialConversationId,
  onSelectRouteId,
  onCreateOrderForContact,
  onOpenOrderDetail,
  onOpenInOrders,
}: ConversationsPageProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = parseViewParam(searchParams.get("vista"));
  const activeView = !isAdmin && requestedView === "config" ? "chats" : requestedView;
  useEffect(() => {
    if (isAdmin || requestedView !== "config") return;
    const next = new URLSearchParams(searchParams);
    next.delete("vista");
    setSearchParams(next, { replace: true });
  }, [isAdmin, requestedView, searchParams, setSearchParams]);

  useEffect(() => {
    void store.load();
    if (activeView === "config") return;
    const refresh = () => {
      if (document.hidden) return;
      if (!store.saving && !store.loading && !document.querySelector("dialog[open]")) void store.load();
      if (!ordersStore.saving && !ordersStore.loading) void ordersStore.loadFromServer();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(timer);
    };
  }, [store, ordersStore, activeView]);

  const [inboxOpen, setInboxOpen] = useState(true);
  const [infoOpen, setInfoOpen] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const [testContactId, setTestContactId] = useState("");
  const [pipelineDrawerConvId, setPipelineDrawerConvId] = useState<string | null>(null);

  // Sync URL conversation ID only on initial mount or genuine external prop changes
  const initialMountSyncedRef = useRef(false);
  const lastAppliedRouteIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!store.loaded) return;
    if (!initialMountSyncedRef.current) {
      initialMountSyncedRef.current = true;
      const queryId = searchParams.get("id") || searchParams.get("chatId");
      const targetId = initialConversationId || queryId || undefined;
      lastAppliedRouteIdRef.current = targetId;
      if (targetId && store.byId(targetId)) {
        store.select(targetId);
        if (window.innerWidth < 640) setInboxOpen(false);
      }
      return;
    }

    if (initialConversationId !== lastAppliedRouteIdRef.current) {
      lastAppliedRouteIdRef.current = initialConversationId;
      if (initialConversationId && store.byId(initialConversationId)) {
        store.select(initialConversationId);
        if (window.innerWidth < 640) setInboxOpen(false);
      }
    }
    // Intentionally omit searchParams after initial mount so view switching or deselect never re-selects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialConversationId, store, store.loaded]);

  // Reset chat sub-tab when switching conversations
  useEffect(() => {
    setShowOrders(false);
    setInfoOpen(false);
  }, [store.selectedId]);

  const setView = (nextView: ConversationViewTab) => {
    if (nextView === "config" && !isAdmin) return;
    const next = new URLSearchParams(searchParams);
    const tab = VIEW_TABS.find((item) => item.id === nextView);
    if (!tab || tab.id === "chats") {
      next.delete("vista");
    } else {
      next.set("vista", tab.query);
    }
    setSearchParams(next, { replace: true });
    if (nextView !== "pipeline") setPipelineDrawerConvId(null);
  };

  // Single route/state transition (never call setSearchParams and navigate in the same tick)
  const openInLiveConsole = (convId: string) => {
    store.select(convId);
    lastAppliedRouteIdRef.current = convId;
    setPipelineDrawerConvId(null);
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setInboxOpen(false);
    }
    if (onSelectRouteId) {
      onSelectRouteId(convId);
    } else {
      setView("chats");
    }
  };

  const handleSelectFromInbox = (id: string | null) => {
    const routeId = id ?? undefined;
    lastAppliedRouteIdRef.current = routeId;
    onSelectRouteId?.(routeId);
    if (id && typeof window !== "undefined" && window.innerWidth < 640) {
      setInboxOpen(false);
    }
  };

  const selected = store.selectedConversation ?? null;

  const handleSendQuickTemplate = async (text: string) => {
    if (!selected || selected.status === "closed" || !store.isChannelAvailable(selected.channel)) return false;
    return (await store.sendAgentMessage(selected.id, text)).ok;
  };

  const testContact = store.byId(testContactId);
  useEffect(() => {
    if (!infoOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setInfoOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [infoOpen]);

  const failure = store.error && (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-error-50 p-3 text-sm text-error-700">
      {store.error}
      <Button size="sm" variant="outline" disabled={store.loading} onClick={() => void store.load()}>Actualizar</Button>
    </div>
  );
  if (!store.loaded) {
    return store.loading || !failure ? <p role="status" className="p-4 text-sm">Cargando conversaciones…</p> : failure;
  }

  const viewNavigation = (
      <nav aria-label="Vistas de conversaciones" className="necto-view-switcher inline-flex min-w-0 max-w-full shrink-0 self-start items-center gap-1 rounded-full border border-gray-200/80 bg-gray-100/90 p-1 dark:border-gray-800 dark:bg-gray-900">
        {VIEW_TABS.filter(tab => tab.id !== "config" || isAdmin).map(({ id, label, Icon }) => {
          const isActive = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 sm:px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-necto ${isActive
                ? "necto-view-active"
                : "text-gray-600 hover:text-ink-body dark:text-gray-400 dark:hover:text-gray-200"}`}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
  );

  return (
    <div className={`flex min-w-0 flex-col gap-3 ${activeView === "chats" ? "orders-live-chat min-h-0 flex-1" : ""}`}>
      <PageMeta
        title={`Necto · Conversaciones (${VIEW_TABS.find((t) => t.id === activeView)?.label ?? "Chat en vivo"})`}
      />

      {failure}
      {store.loading && <p role="status" className="text-xs">Actualizando conversaciones…</p>}
      {activeView === "chats" && viewNavigation}


      {/* View 1: Live 2/3-Pane Console (independent floating rounded panels) */}
      {activeView === "chats" && (
        <div className="conv-workspace relative flex min-h-72 flex-1 gap-3">
          {inboxOpen && (
            <div className="conv-inbox flex min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-xs dark:border-white/10 dark:bg-[#131a2b] sm:w-64 xl:w-80">
              <InboxList
                store={store}
                ordersStore={ordersStore}
                currentOperatorId={currentOperatorId}
                onSelectConversation={handleSelectFromInbox}
              />
            </div>
          )}

          <div
            className={`conv-chat-shell min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-xs dark:border-white/10 dark:bg-[#131a2b] ${
              inboxOpen ? "hidden sm:flex" : "flex"
            }`}
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <ChatPanel
                conversationId={store.selectedId}
                store={store}
                ordersStore={ordersStore}
                businessName={businessName}
                currentOperatorId={currentOperatorId}
                currentOperatorName={currentOperatorName}
                canCollectCash={canCollectCash}
                operators={operators}
                inboxOpen={inboxOpen}
                infoOpen={infoOpen}
                onShowOrders={() => { setShowOrders(true); setInfoOpen(true); }}
                onToggleInbox={() => setInboxOpen((prev) => !prev)}
                onToggleInfo={() => { setShowOrders(false); setInfoOpen((prev) => !prev); }}
                onCreateOrder={onCreateOrderForContact}
                onOpenOrderDetail={onOpenOrderDetail}
                onOpenInOrders={onOpenInOrders}
              />
            </div>

            {selected && (
              <ChatComposer
                key={selected.id}
                conversation={selected}
                store={store}
                ordersStore={ordersStore}
                catalogProducts={catalogProducts}
                currentOperatorId={currentOperatorId}
                currentOperatorName={currentOperatorName}
                onOpenConfig={isAdmin ? () => setView("config") : undefined}
              />
            )}
          </div>

          {infoOpen && selected && (
            <>
              <button type="button" aria-label="Cerrar información" onClick={() => setInfoOpen(false)}
                className="absolute inset-0 z-20 rounded-3xl bg-black/25 xl:hidden" />
              <aside aria-label={`Información de ${selected.contact.name}`}
                className="absolute inset-y-0 right-0 z-30 flex w-full max-w-80 flex-col overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-xl dark:border-white/10 dark:bg-[#131a2b] xl:static xl:w-72 xl:shadow-xs">
                {showOrders ? (
                  <>
                    <div className="flex justify-between border-b border-zinc-200 p-2 dark:border-gray-700">
                      <Button variant="outline" size="sm" onClick={() => setShowOrders(false)}>Volver al contacto</Button>
                      <Button variant="outline" size="sm" onClick={() => setInfoOpen(false)}>Cerrar</Button>
                    </div>
                    <ConversationOrders key={selected.id} conversation={selected} store={store} ordersStore={ordersStore}
                      businessName={businessName} currentOperatorName={currentOperatorName} canCollectCash={canCollectCash}
                      onOpenOrderDetail={onOpenOrderDetail} onOpenInOrders={onOpenInOrders} />
                  </>
                ) : (
                  <OrderContextPanel conversation={selected} store={store} ordersStore={ordersStore}
                    onOpenOrderDetail={onOpenOrderDetail}
                    onSendTemplate={handleSendQuickTemplate} onSwitchToOrdersTab={() => setShowOrders(true)}
                    onClose={() => setInfoOpen(false)} />
                )}
              </aside>
            </>
          )}
        </div>
      )}

      {/* View 2: Seguimiento Pipeline Kanban */}
      {activeView === "pipeline" && (
        <>
          <PipelineBoardView
            isAdmin={isAdmin}
            navigation={viewNavigation}
            store={store}
            ordersStore={ordersStore}
            onOpenChatDrawer={(convId) => setPipelineDrawerConvId(convId)}
            onOpenFullConsole={openInLiveConsole}
            onCreateOrder={(conv) => onCreateOrderForContact?.(conv)}
          />
          <ChatDrawer
            open={pipelineDrawerConvId !== null}
            conversationId={pipelineDrawerConvId}
            store={store}
            ordersStore={ordersStore}
            catalogProducts={catalogProducts}
            businessName={businessName}
            currentOperatorId={currentOperatorId}
            currentOperatorName={currentOperatorName}
            canCollectCash={canCollectCash}
            operators={operators}
            onClose={() => setPipelineDrawerConvId(null)}
            onOpenFullConsole={openInLiveConsole}
            onOpenOrderDetail={onOpenOrderDetail}
            onOpenConfig={isAdmin ? () => {
              setPipelineDrawerConvId(null);
              setView("config");
            } : undefined}
          />
        </>
      )}

      {/* Channel and local assistant settings */}
      {isAdmin && activeView === "config" && (
        <ChannelConfigView
          navigation={viewNavigation}
          store={store}
          ordersStore={ordersStore}
          catalogProducts={catalogProducts}
          businessName={businessName}
        >
          <details className="mt-6 rounded-lg border border-zinc-200 px-4 py-3 text-sm dark:border-gray-700">
            <summary className="cursor-pointer font-medium">Herramientas de prueba · Simular cliente</summary>
            <label className="my-3 flex flex-wrap items-center gap-2">Conversación de prueba
              <select value={testContactId} onChange={(event) => setTestContactId(event.target.value)}
                className="min-w-0 max-w-full rounded-md border border-zinc-300 bg-white p-1.5 dark:border-gray-700 dark:bg-gray-900">
                <option value="">Nuevo contacto</option>
                {store.conversations.map((conv) => <option key={conv.id} value={conv.id}>{conv.contact.name} · {CHANNEL_LABELS[conv.channel]} · {conv.contact.phone}</option>)}
              </select>
            </label>
            {!testContact && (
              <form className="grid min-w-0 gap-3 sm:grid-cols-2" onSubmit={async event => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const result = await store.inbound({
                  name: String(form.get("name")).trim(),
                  phone: String(form.get("phone")).trim(),
                  channel: form.get("channel") as ConversationChannel,
                  text: String(form.get("text")).trim(),
                });
                if (result.ok) openInLiveConsole(result.value.id);
              }}>
                <label className="grid min-w-0 gap-1">Canal
                  <select name="channel" className="rounded-lg border border-gray-300 p-2 dark:bg-gray-900">
                    {Object.entries(CHANNEL_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label className="grid min-w-0 gap-1">Teléfono del cliente
                  <input name="phone" type="tel" required maxLength={32} className="min-w-0 rounded-lg border border-gray-300 p-2" />
                </label>
                <label className="grid min-w-0 gap-1 sm:col-span-2">Nombre del cliente
                  <input name="name" required maxLength={160} className="min-w-0 rounded-lg border border-gray-300 p-2" />
                </label>
                <label className="grid min-w-0 gap-1 sm:col-span-2">Mensaje entrante
                  <textarea name="text" required maxLength={4096} className="min-w-0 rounded-lg border border-gray-300 p-2" />
                </label>
                <p className="text-xs text-gray-500 sm:col-span-2">{LOCAL_MESSAGE_NOTICE}</p>
                <button type="submit" disabled={store.sending} className="w-fit rounded-lg bg-brand-500 px-4 py-2 text-white disabled:opacity-50">
                  {store.sending ? "Guardando…" : "Simular mensaje entrante"}
                </button>
              </form>
            )}
            {testContact && <ChatComposer key={testContact.id} simulation conversation={testContact} store={store}
              ordersStore={ordersStore} catalogProducts={catalogProducts} currentOperatorId={currentOperatorId}
              currentOperatorName={currentOperatorName} />}
          </details>
        </ChannelConfigView>
      )}
    </div>
  );
});
