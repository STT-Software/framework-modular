import { observer } from "mobx-react-lite";
import { useEffect, useMemo } from "react";
import { BuildingOfficeIcon, Squares2X2Icon, ViewColumnsIcon } from "@heroicons/react/24/outline";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { adminAccessStore, SessionRefreshNotice } from "@/modules/business-access/public";
import { BusinessAppShell, Empty, type NavItem } from "@/modules/business-dashboard/public";
import "../../styles/orders-config.css";
import { OperationDashboard } from "../components/OperationDashboard";
import { SalesWorkspace } from "../components/SalesWorkspace";
import { OperatorsPage } from "./OperatorsPage";
import { canAccessPedidosSection, salesSections, type PedidosOperationSectionId } from "../sections";
import { toBackendModality, type PedidosOperationSession } from "../../api/pedidosOperationApi";
import { OrdersStore } from "../stores/OrdersStore";
import { pedidosOperationStore as store } from "../stores/operation.store";

const PedidosOperationPage = observer(() => {
  const { businessId = "", section, id } = useParams();
  const navigate = useNavigate();
  const { search, state } = useLocation();
  useEffect(() => {
    void store.load(businessId);
    return () => store.reset();
  }, [businessId]);

  const view = store.view;
  const readyBusinessId = store.status === "ready" && view?.business.id === businessId ? businessId : "";
  const readyOperatorId = view?.operator.id ?? "";
  const readyProfile = view?.profile;
  const role = store.isAdmin ? "admin" : "operator";

  const serverContext = useMemo<PedidosOperationSession>(() => ({
    role,
    withToken: (call) => adminAccessStore.withToken(call),
  }), [role, readyOperatorId]);

  const ordersStore = useMemo(() => {
    if (!readyBusinessId) return null;
    return new OrdersStore(readyBusinessId, readyProfile, { ...serverContext, actorId: readyOperatorId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyBusinessId, serverContext]);

  useEffect(() => {
    if (!ordersStore) return;
    void ordersStore.loadFromServer();
    return () => {
      ordersStore.clear();
    };
  }, [ordersStore]);

  useEffect(() => {
    if (!ordersStore || (section !== "orders" && section !== "dashboard" && section !== "carriers")) return;
    const refresh = () => {
      if (!document.hidden && !ordersStore.loading) void ordersStore.loadFromServer();
    };
    if (ordersStore.loaded) refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    const timer = section !== "carriers" ? window.setInterval(refresh, 15000) : undefined;
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
    };
  }, [section, ordersStore]);

  if (store.status === "signed-out") return <Navigate to="/business/access" replace />;
  if (store.status === "unpublished") {
    return <Empty title="Pedidos pendiente de publicación"
      text={store.isAdmin ? "Revisa y publica la configuración para abrir la operación." : "El administrador aún debe publicar la configuración de Pedidos."}
      action={store.isAdmin
        ? <Link to={`/business/pedidos/${businessId}/review`}>Revisar configuración</Link>
        : <Link to="/business/access">Volver al acceso</Link>} />;
  }
  if (store.status === "error" && store.refreshError) {
    return <SessionRefreshNotice error={store.refreshError} onRetry={() => void store.load(businessId)} />;
  }
  if (store.status === "error" || store.status === "unavailable") {
    return <Empty title={store.status === "error" ? "No pudimos abrir Pedidos" : "Acceso a Pedidos pendiente"}
      text={store.error ?? "Pide al administrador que revise tu asignación al módulo."}
      action={<Link to="/business/access">Volver al acceso</Link>} />;
  }
  if (store.status !== "ready" || view?.business.id !== businessId || !ordersStore) {
    return <p className="oc-status-shell" role="status">Cargando el espacio de Pedidos…</p>;
  }

  const base = `/business/app/${businessId}/pedidos`;
  const selected = salesSections.find(item => item.id === section);
  if (section !== "dashboard" && !selected) return <Navigate to={base + "/dashboard"} replace />;
  if (id && section !== "orders" && section !== "incidents" && section !== "conversations") {
    return <Navigate to={base + "/" + section} replace />;
  }
  const activeSectionId: PedidosOperationSectionId = selected?.id ?? "dashboard";
  const operatorStages = ordersStore.loaded ? ordersStore.actorStages : view.operator.stages;
  const operationView = {
    ...view,
    profile: ordersStore.policy?.profile ?? view.profile,
    modalities: ordersStore.policy?.modalities.map(toBackendModality) ?? view.modalities,
    confirmationMode: ordersStore.confirmationMode ?? view.confirmationMode,
    operator: { ...view.operator, stages: operatorStages },
  };
  const authorized = canAccessPedidosSection(activeSectionId, store.isAdmin, operatorStages);
  const authorizedSalesSections = salesSections.filter(item =>
    canAccessPedidosSection(item.id, store.isAdmin, operatorStages),
  );
  const params = new URLSearchParams(search);
  const salesTracking = section === "conversations" && ["seguimiento", "pipeline"].includes(params.get("vista") ?? "");
  const title = !authorized ? "Acceso restringido" : salesTracking ? "Seguimiento de ventas" : selected?.name ?? "Inicio";
  const dispatchOnly = !store.isAdmin && operatorStages.length === 1 && operatorStages[0] === "dispatch";
  const ordersPath = base + "/orders";
  const ordersEntry = dispatchOnly ? ordersPath + "?vista=lista&grupo=preparing&etapa=ready" : ordersPath;
  const searchScope = businessId + ":" + view.operator.id;
  const sectionNav: NavItem[] = authorizedSalesSections.map(item => ({
    to: item.id === "orders" ? ordersEntry : base + "/" + item.id,
    label: item.name,
    icon: <item.Icon className="size-5" aria-hidden="true" />,
    group: item.group,
    current: item === selected && !salesTracking,
  }));
  const nav: NavItem[] = [
    { to: base + "/dashboard", label: "Inicio", icon: <Squares2X2Icon className="size-5" aria-hidden="true" />, current: !selected },
    ...sectionNav.filter(item => item.group === "Operación"),
    ...(authorizedSalesSections.some(item => item.id === "conversations") ? [{
      to: base + "/conversations?vista=seguimiento", label: "Seguimiento de ventas",
      icon: <ViewColumnsIcon className="size-5" aria-hidden="true" />, group: "Comercial", current: salesTracking,
    }] : []),
    ...sectionNav.filter(item => item.group === "Comercial"),
    { to: "/business/access", label: "Negocios", icon: <BuildingOfficeIcon className="size-5" aria-hidden="true" />, group: "Administración" },
    ...sectionNav.filter(item => item.group === "Administración"),
  ];
  const signOut = async () => {
    ordersStore.clear();
    await adminAccessStore.leave("Cerraste sesión.");
    navigate("/business/access", { replace: true });
  };
  // «Inicio» y «Operadores» usan el mismo marco que Turnos (`nd-`); el resto del espacio de Pedidos conserva su propio diseño.
  const team = selected?.id === "operators";
  const canOpenIncidents = canAccessPedidosSection("incidents", store.isAdmin, operatorStages);

  return (
    <BusinessAppShell businessId={businessId} businessName={view.business.name} businessSubtitle="Módulo de Pedidos" navTitle="PEDIDOS"
      className="orders-operation-shell"
      showFooter={false}
      nav={nav}
      businessesLink={{ to: "/business/access", label: "Negocios" }}
      logoTo={base + "/dashboard"}
      person={{ name: view.operator.name, email: view.operator.email, roleLabel: store.isAdmin ? "Administrador del negocio" : "Operador · Pedidos", isAdmin: store.isAdmin }}
      crumbs={selected ? [{ label: "Inicio", href: base + "/dashboard" }, { label: title }] : [{ label: title }]}
      settingsTo={store.isAdmin ? `/business/pedidos/${businessId}/profile` : undefined}
      onSignOut={() => void signOut()} documentTitle={title}>
      {!authorized ? (
        <Empty
          title="Acceso restringido"
          text="Tu perfil operativo no tiene permisos para acceder a esta sección de Pedidos. Solicita al administrador el ajuste de tus etapas si lo necesitas."
          action={
            <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="nd-secondary" onClick={() => navigate(base + "/dashboard")}>
                Volver al inicio
              </button>
              <button type="button" className="nd-primary" onClick={() => navigate(base + "/orders")}>
                Ir a Pedidos
              </button>
            </div>
          }
        />
      ) : !selected ? (
        <OperationDashboard view={operationView} operatorCount={store.operatorCount} operators={store.operators} isAdmin={store.isAdmin}
          orders={ordersStore.loaded ? ordersStore.orders : undefined}
          loadError={ordersStore.error}
          onOpenOrders={() => navigate(ordersEntry)}
          onOpenList={query => navigate(ordersPath + "?vista=lista&" + query)}
          onSearch={orderQuery => navigate(ordersPath, { state: { searchScope, orderQuery } })}
          onOpenIncidents={canOpenIncidents ? () => navigate(base + "/incidents") : undefined}
          onOpenOperators={store.isAdmin ? () => navigate(base + "/operators") : undefined} />
      ) : team ? (
        <OperatorsPage />
      ) : (
        <div className="oc-root is-workspace-shell">
          <SalesWorkspace key={businessId + ":" + view.operator.id} view={operationView} isAdmin={store.isAdmin} operators={store.operators} ordersStore={ordersStore} serverContext={serverContext} section={selected.id} detailId={id}
            openSection={(target, detail) => {
              const path = base + "/" + target + (detail ? "/" + encodeURIComponent(detail) : "");
              if (target === "orders" && section === "orders") {
                if (!detail && state?.returnToOrders && state?.searchScope === searchScope) {
                  navigate(-1);
                  return;
                }
                const next = new URLSearchParams(search);
                next.delete("detalle");
                const fromList = Boolean(detail && !id && !params.has("detalle"));
                navigate({ pathname: path, search: next.toString() }, {
                  replace: !fromList,
                  preventScrollReset: true,
                  state: { ...state, searchScope, returnToOrders: fromList || Boolean(detail && state?.returnToOrders) },
                });
                return;
              }
              navigate(target === "incidents" && section === target ? path + search : path);
            }}>
            {null}
          </SalesWorkspace>
        </div>
      )}
    </BusinessAppShell>
  );
});

export default PedidosOperationPage;
