import { useEffect, useMemo, useState, type ReactNode } from "react";
import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import type { OrderOperator, PedidosOperatorView } from "../../types";
import { STAGE_LABELS, type Order } from "../domain/order";
import type { Conversation } from "../domain/conversationsDomain";
import { OrdersStore } from "../stores/OrdersStore";
import { incidentsApi, type PedidosOperationSession } from "../../api/pedidosOperationApi";
import { PickupStore } from "../stores/PickupStore";
import { IncidentStore } from "../stores/IncidentStore";
import { CatalogStore } from "../stores/CatalogStore";
import { ConversationsStore } from "../stores/ConversationsStore";
import { CarriersPage } from "../pages/CarriersPage";
import { IncidentsPage } from "../pages/IncidentsPage";
import { IncidentDetailPage } from "../pages/IncidentDetailPage";
import { CatalogPage } from "../pages/CatalogPage";
import { AnalyticsPage } from "../pages/AnalyticsPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ConversationsPage } from "../pages/ConversationsPage";
import { OrderDetailModal } from "./OrderDetailModal";
import { CreateOrderModal } from "./CreateOrderModal";
import { ChatDrawer } from "./conversations/ChatDrawer";
import { canAccessPedidosSection, type SalesSection } from "../sections";
import { canResolve } from "../domain/incidentDomain";
import { getOrderPermissions } from "../domain/permissions";
import "../styles/sales.css";

export interface SalesWorkspaceProps {
  section?: SalesSection;
  detailId?: string;
  view: PedidosOperatorView;
  isAdmin?: boolean;
  operators?: OrderOperator[];
  ordersStore?: OrdersStore;
  serverContext: PedidosOperationSession;
  openSection: (section: SalesSection, id?: string) => void;
  children: ReactNode;
}

export const SalesWorkspace = observer(({
  section,
  detailId,
  view,
  isAdmin = true,
  operators = [],
  ordersStore: providedOrdersStore,
  serverContext,
  openSection,
  children,
}: SalesWorkspaceProps) => {
  const navigate = useNavigate();
  const businessId = view.business.id;
  const [fallbackOrdersStore] = useState(
    () =>
      providedOrdersStore ??
      new OrdersStore(businessId, view.profile, serverContext),
  );
  const ordersStore = providedOrdersStore ?? fallbackOrdersStore;
  const [catalogStore] = useState(() =>
    new CatalogStore(businessId, view.profile, isAdmin ? serverContext.withToken : undefined),
  );
  const pickupStore = useMemo(() => new PickupStore(businessId, serverContext), [businessId, serverContext]);
  const incidentStore = useMemo(() => new IncidentStore(
    incidentsApi(businessId, serverContext), ordersStore, view.schedule.timezone,
  ), [businessId, serverContext, ordersStore, view.schedule.timezone]);
  const canViewIncidents = canAccessPedidosSection("incidents", isAdmin, view.operator.stages);
  useEffect(() => {
    if (!canViewIncidents || !section || section === "carriers" || section === "catalog") return;
    const refresh = () => {
      if (!document.hidden && !incidentStore.saving) void incidentStore.reload();
    };
    void incidentStore.reload();
    if (section !== "orders") return;
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [canViewIncidents, incidentStore, section]);

  const [conversationsStore] = useState(
    () => new ConversationsStore(businessId, serverContext),
  );

  useEffect(() => {
    if (providedOrdersStore) return;
    void ordersStore.loadFromServer();
    return () => {
      ordersStore.clear();
    };
  }, [providedOrdersStore, ordersStore]);

  useEffect(() => {
    if (view.profile) {
      catalogStore.applyProfile(view.profile);
      ordersStore.applyProfileLabels(view.profile);
    }
  }, [view.profile, catalogStore, ordersStore]);

  useEffect(() => {
    void catalogStore.load();
  }, [catalogStore]);

  const [previewOrderId, setPreviewOrderId] = useState<string | null>(null);
  const [chatDrawerState, setChatDrawerState] = useState<{
    order?: Order | null;
    conversationId?: string | null;
  } | null>(null);
  const [createFromConv, setCreateFromConv] = useState<Conversation | null>(null);

  const { canOpenChat, canCreateOrder } = getOrderPermissions(isAdmin, view.operator.stages);
  useEffect(() => {
    if (canOpenChat && (section === "orders" || section === "analytics" || section === "incidents")) {
      void conversationsStore.load();
    }
  }, [canOpenChat, conversationsStore, section]);

  if (!section) return <>{children}</>;

  if (!canAccessPedidosSection(section, isAdmin, view.operator.stages)) {
    return (
      <section className="sales-workspace">
        <div className="mx-auto my-10 flex max-w-md flex-col items-center rounded-2xl border border-gray-200 bg-white px-6 py-10 text-center shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
            <ExclamationTriangleIcon className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-ink-title dark:text-white">
            Acceso restringido
          </h2>
          <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
            Tu perfil operativo no tiene permisos para acceder a esta sección de Pedidos.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/business/app/${businessId}/pedidos/dashboard`)}
            >
              Volver al inicio
            </Button>
            <Button variant="primary" size="sm" onClick={() => openSection("orders")}>
              Ir a Pedidos
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const canCollectCash =
    isAdmin || (ordersStore.loaded ? ordersStore.actorCanCollectCash : Boolean(view.operator.canCollectCash));

  const previewOrder: Order | null = previewOrderId
    ? (ordersStore.byId(previewOrderId) ?? null)
    : null;

  const teamOperators =
    operators.length > 0
      ? operators.filter(op => op.stages.includes("confirmation")).map((op) => ({ id: op.id, name: op.name, email: op.email }))
      : [{ id: view.operator.id, name: view.operator.name, email: view.operator.email }];

  const openOrderDetailByCode = (orderCode: string) => {
    const found = ordersStore.byCode(orderCode) ?? ordersStore.byId(orderCode);
    if (found) setPreviewOrderId(found.id);
  };

  const openChatForOrder = (order: Order) => {
    if (!canOpenChat) return;
    setPreviewOrderId(null);
    const existing = conversationsStore.byPhone(order.customerPhone);
    setChatDrawerState({ order, conversationId: existing?.id ?? null });
  };

  const openChatForPhone = (phone: string) => {
    if (!canOpenChat) return;
    const order = ordersStore.orders.find(item => item.customerPhone === phone);
    const existing = conversationsStore.byPhone(phone);
    setChatDrawerState({ conversationId: existing?.id ?? null, order });
  };

  const openFullConversation = (conversationId: string) => {
    setChatDrawerState(null);
    conversationsStore.select(conversationId);
    openSection("conversations", conversationId);
  };

  const openConversationsConfig = () => {
    if (!isAdmin) return;
    setChatDrawerState(null);
    navigate(`/business/app/${businessId}/pedidos/conversations?vista=config`);
  };

  const selectedIncident = section === "incidents" && detailId ? incidentStore.byId(detailId) : undefined;
  const activeId = selectedIncident && canResolve(selectedIncident) ? selectedIncident.id : undefined;
  const tracking = section === "incidents" && !activeId ? selectedIncident?.trackingNumber ?? detailId : undefined;
  const linkedId = tracking ? incidentStore.byTracking(tracking)[0]?.orderId : undefined;
  const linkedOrderForTracking = linkedId ? ordersStore.byId(linkedId) : undefined;
  const linkedOrderStatusLabel = linkedOrderForTracking
    ? (ordersStore.columns.find((c) => c.id === linkedOrderForTracking.stage)?.label ??
      STAGE_LABELS[linkedOrderForTracking.stage] ??
      linkedOrderForTracking.stage)
    : undefined;

  const needsOrdersData = section === "orders" || section === "analytics";
  const waitingForIncidents = section === "incidents" && !incidentStore.loaded;
  const showInitialLoading = (needsOrdersData && ordersStore.loading && !ordersStore.loaded)
    || (waitingForIncidents && !incidentStore.error);

  return (
    <section className="sales-workspace">
      {canOpenChat && section !== "conversations" && conversationsStore.error && (
        <p role="alert" className="rounded-xl bg-error-50 p-3 text-sm text-error-700">
          Conversaciones · {conversationsStore.error}
        </p>
      )}
      {section === "incidents" && incidentStore.error && (
        <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-error-50 p-3 text-sm text-error-700">
          {incidentStore.error}
          <Button size="sm" variant="outline" disabled={incidentStore.loading || incidentStore.saving}
            onClick={() => void incidentStore.reload()}>Actualizar novedades</Button>
        </div>
      )}
      {section === "incidents" && incidentStore.loaded && incidentStore.loading && (
        <p role="status" className="text-sm text-gray-500">Actualizando bandeja…</p>
      )}
      {section === "incidents" && incidentStore.saving && (
        <p role="status" className="text-sm text-gray-500">Actualizando novedad…</p>
      )}
      {ordersStore.error && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300"
        >
          <div className="flex items-center gap-2 font-medium">
            <ExclamationTriangleIcon className="size-4 shrink-0" />
            <span>{ordersStore.error}</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void ordersStore.loadFromServer()}
          >
            Reintentar
          </Button>
        </div>
      )}

      {showInitialLoading ? (
        <SkeletonGroup label="Cargando pedidos del negocio" className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <Skeleton width={220} height={28} radius={8} />
              <Skeleton width={340} height={14} radius={6} />
            </div>
            <Skeleton width={140} height={40} radius={10} />
          </div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="space-y-3 rounded-2xl border border-gray-200/80 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-900"
              >
                <Skeleton width="60%" height={18} radius={6} />
                <Skeleton width="100%" height={92} radius={12} />
                <Skeleton width="100%" height={92} radius={12} />
              </div>
            ))}
          </div>
        </SkeletonGroup>
      ) : (
        <>
          {section === "orders" && (
            <OrdersPage
              businessId={businessId}
              businessName={view.business.name}
              operatorName={view.operator.name}
              isAdmin={isAdmin}
              canCollectCash={canCollectCash}
              searchScope={businessId + ":" + view.operator.id}
              selected={detailId ?? ""}
              setSelected={(id) => openSection("orders", id || undefined)}
              ordersStore={ordersStore}
              incidentsStore={incidentStore}
              conversationsStore={canOpenChat ? conversationsStore : undefined}
              catalogProducts={catalogStore.salesProducts}
              stages={view.operator.stages}
              modalities={view.modalities}
              openCatalog={() => openSection("catalog")}
              openIncidents={() => openSection("incidents")}
              onOpenChat={canOpenChat ? openChatForOrder : undefined}
            />
          )}

      {section === "incidents" && !waitingForIncidents &&
        (tracking ? (
          <IncidentDetailPage
            trackingNumber={tracking}
            store={incidentStore}
            hasLinkedOrder={Boolean(linkedOrderForTracking)}
            linkedOrderStatusLabel={linkedOrderStatusLabel}
            onBack={() => openSection("incidents")}
            onOpenOrderDetail={openOrderDetailByCode}
            onOpenChat={canOpenChat ? openChatForPhone : undefined}
          />
        ) : (
          <IncidentsPage
            store={incidentStore}
            activeIncidentId={activeId}
            setActiveIncidentId={(id) => openSection("incidents", id ?? undefined)}
            onOpenTracking={(tracking) => openSection("incidents", tracking)}
          />
        ))}

      {section === "carriers" && (
        <CarriersPage
          store={pickupStore}
          ordersStore={ordersStore}
          configurationPath={isAdmin ? `/business/pedidos/${businessId}/fulfillment` : undefined}
        />
      )}

      {section === "catalog" && (
        <CatalogPage
          store={catalogStore}
          businessId={businessId}
          businessName={view.business.name}
          profile={catalogStore.profile}
        />
      )}

      {section === "conversations" && (
        <ConversationsPage
          isAdmin={isAdmin}
          store={conversationsStore}
          ordersStore={ordersStore}
          catalogProducts={catalogStore.salesProducts}
          businessName={view.business.name}
          currentOperatorId={view.operator.id}
          currentOperatorName={view.operator.name}
          canCollectCash={canCollectCash}
          operators={teamOperators}
          initialConversationId={detailId}
          onSelectRouteId={(id) => openSection("conversations", id)}
          onCreateOrderForContact={(conv) => setCreateFromConv(conv)}
          onOpenOrderDetail={(order) => setPreviewOrderId(order.id)}
          onOpenInOrders={(orderId) => openSection("orders", orderId)}
        />
      )}

          {section === "analytics" && (
            <AnalyticsPage
              orders={ordersStore.orders}
              enabledModalities={view.modalities}
              hasConversation={(phone) => conversationsStore.hasConversation(phone)}
              onOpenOrderDetail={(order) => setPreviewOrderId(order.id)}
              onOpenChat={canOpenChat ? openChatForOrder : undefined}
            />
          )}
        </>
      )}

      <OrderDetailModal
        open={previewOrder !== null}
        order={previewOrder}
        businessId={businessId}
        businessName={view.business.name}
        operatorName={view.operator.name}
        isAdmin={isAdmin}
        canCollectCash={canCollectCash}
        allowedStages={view.operator.stages}
        ordersStore={ordersStore}
        incidentsStore={incidentStore}
        conversationsStore={canOpenChat ? conversationsStore : undefined}
        onClose={() => setPreviewOrderId(null)}
        onOpenChat={canOpenChat ? openChatForOrder : undefined}
        readOnly={section === "analytics"}
      />

      <ChatDrawer
        open={canOpenChat && chatDrawerState !== null}
        conversationId={chatDrawerState?.conversationId ?? null}
        order={chatDrawerState?.order ?? null}
        store={conversationsStore}
        ordersStore={ordersStore}
        catalogProducts={catalogStore.salesProducts}
        businessName={view.business.name}
        currentOperatorId={view.operator.id}
        currentOperatorName={view.operator.name}
        canCollectCash={canCollectCash}
        operators={teamOperators}
        onClose={() => setChatDrawerState(null)}
        onOpenFullConsole={openFullConversation}
        onOpenOrderDetail={(order) => setPreviewOrderId(order.id)}
        onOpenConfig={isAdmin ? openConversationsConfig : undefined}
      />

      <CreateOrderModal
        open={canCreateOrder && createFromConv !== null}
        isAdmin={isAdmin}
        stages={view.operator.stages}
        canCollectCash={canCollectCash}
        businessId={businessId}
        businessName={view.business.name}
        operatorName={view.operator.name}
        ordersStore={ordersStore}
        catalogProducts={catalogStore.salesProducts}
        modalities={view.modalities}
        initialCustomerName={createFromConv?.contact.name}
        initialCustomerPhone={createFromConv?.contact.phone}
        initialAddressStreet={createFromConv?.contact.address}
        initialChatId={createFromConv?.id}
        onOrderCreated={canOpenChat ? order => void conversationsStore.notifyOrderEvent(order, "advanced") : undefined}
        onSendReceiptToChat={canOpenChat ? async (order, message) => {
          const result = await conversationsStore.sendOrderReceiptToChat(order, message, createFromConv?.id);
          if (!result.ok) return false;
          setCreateFromConv(null);
          openFullConversation(result.value.id);
          return true;
        } : undefined}
        onClose={() => setCreateFromConv(null)}
        onOpenCatalog={isAdmin ? () => {
          setCreateFromConv(null);
          openSection("catalog");
        } : undefined}
        onGoToDetail={(order) => {
          setCreateFromConv(null);
          setPreviewOrderId(order.id);
        }}
      />
    </section>
  );
});
