import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { Link, Navigate, NavLink, useParams } from "react-router";
import {
  ArrowLeftEndOnRectangleIcon, ChevronRightIcon,
  LifebuoyIcon, LockClosedIcon, Squares2X2Icon, UserGroupIcon,
} from "@heroicons/react/24/outline";
import { NectoLogo } from "@/brand/NectoLogo";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { PanelToggleIcon } from "@/icons";
import { SuperAdminLoginForm, superAdminSessionStore } from "@/modules/super-admin-auth";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button/ThemeIconButton";
import { PageMeta } from "@/shell/meta";
import { accountEmailProblem } from "./accountEmail";
import { ClientDrawer, type DrawerView } from "./ClientDrawer";
import { ClientDirectory } from "./ClientDirectory";
import { Avatar, Badge, IconButton, Panel } from "./DashboardElements";
import { DashboardSummary } from "./DashboardSummary";
import { dashboardPath } from "./dashboardModel";
import { internalApi, InternalApiError, type ClientSummary, type DashboardData, type NewCase, type SupportCase } from "./internalApi";
import { SupportQueue } from "./SupportQueue";
import "./internal-dashboard.css";

const views = {
  resumen: { label: "Resumen", path: dashboardPath, Icon: Squares2X2Icon },
  directorio: { label: "Directorio", path: `${dashboardPath}/directorio`, Icon: UserGroupIcon },
  soporte: { label: "Soporte", path: `${dashboardPath}/soporte`, Icon: LifebuoyIcon },
} as const;

type View = keyof typeof views;
const CaseAccountEmailAction = lazy(() => import("./CaseAccountEmailAction"));
const CaseBusinessActions = lazy(() => import("./CaseBusinessActions"));

type LoadState = { status: "loading" | "sign-in" | "forbidden" | "failed" } | { status: "ready"; data: DashboardData };

function businessActionProblem(error: unknown) {
  if (error instanceof InternalApiError) {
    switch (error.code) {
      case "support-case-resolved": return "El caso ya fue resuelto.";
      case "support-business-not-found": return "Ese negocio ya no está disponible en la cuenta de este caso.";
      case "support-same-owner": return "Elige una cuenta distinta del propietario actual.";
      case "support-owner-not-found": return "La cuenta de destino ya no está disponible. Selecciona otra cuenta registrada.";
      case "support-business-confirmation-mismatch": return "Escribe el nombre exacto del negocio para confirmar la transferencia.";
      case "support-business-changed": return "El negocio cambió desde que lo abriste. Revisa sus valores actuales y vuelve a intentarlo.";
      case "support-action-pending": return "Hay un cambio pendiente en el caso. Usa la opción Reintentar cambio.";
      case "support-business-operation-reused":
      case "support-action-conflict": return "El estado cambió mientras aplicábamos la acción. Revisa el caso y el negocio antes de continuar.";
      case "support-action-not-found": return "El cambio pendiente ya no está disponible. Revisa el historial del caso.";
    }
    if (error.status === 400) return "Revisa los datos de la acción y vuelve a intentarlo.";
    if (error.status === 404) return "El caso o el negocio ya no está disponible.";
  }
  return "No pudimos confirmar el resultado. Revisa el historial o reintenta el mismo cambio.";
}

function Navigation({ className }: { className: string }) {
  return <nav className={className} aria-label="Panel de clientes">
    {Object.values(views).map(({ label, path, Icon }) => (
      <NavLink to={path} key={path} end title={label}
        className={({ isActive }) => `menu-item group ${isActive ? "menu-item-active" : "menu-item-inactive"}`}>
        {({ isActive }) => <>
          <span className={`menu-item-icon-size ${isActive ? "menu-item-icon-active" : "menu-item-icon-inactive"}`} aria-hidden="true">
            <Icon />
          </span>
          <span className="ni-nav-label">{label}</span>
        </>}
      </NavLink>
    ))}
  </nav>;
}

function DashboardSkeleton() {
  return <SkeletonGroup className="ni-shell ni-loading" label="Cargando el panel interno">
    <Skeleton className="ni-loading-sidebar" height={480} radius={18} />
    <div className="ni-view"><Skeleton height={62} radius={18} /><Skeleton height={184} radius={18} /><Skeleton height={320} radius={18} /></div>
  </SkeletonGroup>;
}

function Gate({ title, message, retry, onSwitchAccount }: {
  title: string;
  message: string;
  retry?: () => void;
  onSwitchAccount?: () => void;
}) {
  return <main className="ni-dashboard ni-gate">
    <Panel className="ni-gate-card">
      <Link to="/" className="ni-logo" aria-label="Ir al inicio de Necto"><NectoLogo width={139} height={20} /></Link>
      <span className="ni-row-icon ni-tone-purple"><LockClosedIcon aria-hidden="true" /></span>
      <h1>{title}</h1><p>{message}</p>
      <div className="ni-gate-actions">
        {retry ? <Button className="ni-primary" onClick={retry}>Reintentar</Button> : <Link className="ni-link-button" to="/">Volver a Necto</Link>}
        {onSwitchAccount && <Button variant="ghost" onClick={onSwitchAccount}>Cambiar de cuenta</Button>}
      </div>
    </Panel>
  </main>;
}

function PanelSignIn() {
  return <main className="ni-dashboard ni-gate" aria-labelledby="ni-sign-in-title">
    <Panel className="ni-gate-card">
      <Link to="/" className="ni-logo" aria-label="Ir al inicio de Necto"><NectoLogo width={139} height={20} /></Link>
      <span className="ni-row-icon ni-tone-purple"><LockClosedIcon aria-hidden="true" /></span>
      <h1 id="ni-sign-in-title">Acceso al panel interno</h1>
      <p>Inicia sesión con tu cuenta autorizada del equipo de Necto.</p>
      <div className="ni-sign-in-form">
        <Suspense fallback={<Skeleton height={180} radius={12} />}>
          <SuperAdminLoginForm />
        </Suspense>
      </div>
      <div className="ni-gate-actions"><Link className="ni-link-button" to="/">Volver a Necto</Link></div>
    </Panel>
  </main>;
}

function Dashboard({ token, view }: { token: string | null; view: View }) {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState<DrawerView | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [projection, setProjection] = useState<"ready" | "loading" | "failed">("ready");
  const latestRefresh = useRef<AbortController | null>(null);

  const handleAccessError = useCallback((status: number) => {
    if (status === 401) {
      setLoad({ status: "sign-in" });
      if (token && superAdminSessionStore.accessToken === token) superAdminSessionStore.signOut();
      return true;
    }
    if (status === 403) {
      setLoad({ status: "forbidden" });
      return true;
    }
    return false;
  }, [token]);

  useEffect(() => () => latestRefresh.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    internalApi.dashboard(token, controller.signal).then(data => {
      if (!controller.signal.aborted) setLoad({ status: "ready", data });
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof InternalApiError && handleAccessError(error.status)) return;
      setLoad({ status: "failed" });
    });
    return () => controller.abort();
  }, [token, attempt, handleAccessError]);

  function changeDrawer(next: DrawerView | null) {
    setActionError("");
    setMessage("");
    setDrawer(next);
  }

  function showClient(client: ClientSummary) {
    changeDrawer({ type: "client", clientId: client.id });
  }

  function showCase(item: SupportCase, fromClient?: string) {
    changeDrawer({ type: "case", caseId: item.id, fromClient });
  }

  function storeCase(item: SupportCase, email?: string) {
    setLoad(current => current.status === "ready" ? {
      status: "ready",
      data: {
        ...current.data,
        cases: [item, ...current.data.cases.filter(previous => previous.id !== item.id)],
        clients: email ? current.data.clients.map(client => client.id === item.clientId ? { ...client, email } : client) : current.data.clients,
      },
    } : current);
  }

  async function refreshDashboard() {
    latestRefresh.current?.abort();
    const controller = new AbortController();
    latestRefresh.current = controller;
    setProjection("loading");
    try {
      const data = await internalApi.dashboard(token, controller.signal);
      if (controller.signal.aborted) return;
      setLoad({ status: "ready", data });
      setProjection("ready");
      return data;
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof InternalApiError && handleAccessError(error.status)) return;
      setProjection("failed");
    }
  }

  async function changeAccountEmail(caseId: string, operationId: string, request: () => Promise<SupportCase>) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    const applied = (item?: SupportCase) => item?.history.find(entry => entry.emailChange?.operationId === operationId)?.emailChange;
    const success = "Correo de cuenta actualizado y registrado en el historial.";
    try {
      const item = await request();
      const change = applied(item);
      storeCase(item, change?.to);
      setMessage(change ? success : "Código enviado al nuevo correo.");
      if (change) await refreshDashboard();
    } catch (error) {
      if (error instanceof InternalApiError && handleAccessError(error.status)) return;
      const data = await refreshDashboard();
      const item = data?.cases.find(record => record.id === caseId);
      if (applied(item)) setMessage(success);
      else setActionError(accountEmailProblem(error));
    } finally {
      setBusy(false);
    }
  }

  async function changeBusiness(caseId: string, operationId: string, request: () => Promise<SupportCase>) {
    if (busy) return "Hay otro cambio en curso.";
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const updated = await request();
      storeCase(updated);
      setMessage("Cambio aplicado y registrado en el historial.");
      await refreshDashboard();
      return null;
    } catch (error) {
      const httpError = error instanceof InternalApiError ? error : undefined;
      if (httpError && handleAccessError(httpError.status)) return null;
      const problem = businessActionProblem(error);
      const mayHaveApplied = !httpError || httpError.status >= 500 || httpError.code === "support-action-pending";
      if (mayHaveApplied || httpError?.status === 409 || httpError?.status === 404) {
        const refreshed = await refreshDashboard();
        const confirmed = mayHaveApplied && refreshed?.cases.find(item => item.id === caseId)?.history.some(entry => entry.action?.operationId === operationId);
        if (confirmed) {
          setMessage("Cambio aplicado y registrado en el historial.");
          return null;
        }
      }
      if (httpError?.code === "support-case-resolved") setActionError(problem);
      return problem;
    } finally {
      setBusy(false);
    }
  }

  async function changeCase(request: () => Promise<SupportCase>, success: string, openCreated?: (item: SupportCase) => void) {
    if (busy) return false;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const item = await request();
      storeCase(item);
      openCreated?.(item);
      setMessage(success);
      return true;
    } catch (error) {
      if (error instanceof InternalApiError) {
        if (handleAccessError(error.status)) return false;
        if (error.status === 409) {
          setActionError(error.code === "support-action-pending"
            ? "Completa el cambio pendiente antes de resolver el caso."
            : "Otro miembro del equipo ya resolvió este caso.");
          await refreshDashboard();
          return false;
        }
        if (error.status === 404) {
          setActionError("La cuenta o el caso ya no está disponible.");
          return false;
        }
      }
      setActionError("Inténtalo de nuevo en unos momentos.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (load.status === "loading") return <main className="ni-dashboard ni-workspace-style necto-lienzo"><DashboardSkeleton /></main>;
  if (load.status === "sign-in") return <PanelSignIn />;
  if (load.status === "forbidden") return <Gate title="Acceso reservado al equipo de Necto" message="Tu cuenta no tiene permiso para abrir el panel interno."
    onSwitchAccount={token ? () => superAdminSessionStore.signOut() : undefined} />;
  if (load.status === "failed") return <Gate title="No pudimos cargar el panel" message="Comprueba tu conexión e inténtalo de nuevo."
    onSwitchAccount={token ? () => superAdminSessionStore.signOut() : undefined} retry={() => {
      setLoad({ status: "loading" });
      setAttempt(value => value + 1);
    }} />;
  if (load.status !== "ready") return null;

  const { data } = load;
  const localMode = data.localAccess;
  const item = drawer?.type === "case" ? data.cases.find(candidate => candidate.id === drawer.caseId) : undefined;
  const clientId = drawer?.type === "case" ? item?.clientId : drawer?.clientId;
  const client = data.clients.find(candidate => candidate.id === clientId);

  return <div className={`ni-dashboard ni-workspace-style necto-lienzo${compact ? " ni-dashboard-compact" : ""}`}>
    <a href="#ni-main" className="ni-skip">Saltar al contenido</a>
    <div className="ni-shell">
      <aside className="ni-sidebar ni-panel" id="ni-sidebar">
        <Link to={dashboardPath} className="ni-logo" aria-label="Necto · Resumen">
          {compact ? <NectoLogo variant="mark" width={35} height={35} /> : <NectoLogo width={142} height={21} />}
        </Link>
        <div className="ni-workspace-label">
          <span className="ni-workspace-mark" aria-hidden="true"><NectoLogo variant="mark" width={18} height={18} /></span>
          <div><strong>Panel interno</strong><small>Equipo de Necto</small></div>
        </div>
        <Navigation className="ni-nav" />
      </aside>
      <div className="ni-workspace">
        <header className="ni-topbar ni-panel">
          <div className="ni-topbar-left">
            <button className="ni-icon-button ni-collapse" type="button" aria-label={compact ? "Expandir navegación" : "Contraer navegación"} aria-expanded={!compact} aria-controls="ni-sidebar" onClick={() => setCompact(value => !value)}>
              <span aria-hidden="true"><PanelToggleIcon filled={!compact} /></span>
            </button>
            <Link to={dashboardPath} className="ni-logo ni-mobile-logo" aria-label="Necto · Resumen"><NectoLogo width={115} height={17} /></Link>
            <p className="ni-breadcrumb">Panel interno <ChevronRightIcon aria-hidden="true" /> <strong>{views[view].label}</strong></p>
          </div>
          <div className="ni-topbar-right">
            <ThemeIconButton className="ni-icon-button" />
            {localMode ? <Badge tone="amber">Modo local</Badge> : <>
              <div className="ni-staff" title={data.staff.email}><Avatar name={data.staff.username} /><span>{data.staff.username}</span></div>
              <IconButton label="Cerrar sesión" onClick={() => superAdminSessionStore.signOut()}><ArrowLeftEndOnRectangleIcon aria-hidden="true" /></IconButton>
            </>}
          </div>
          <Navigation className="ni-mobile-nav" />
        </header>
        <main id="ni-main" tabIndex={-1} className="necto-panel ni-workspace-content">
          {projection === "loading" && <Panel className="ni-projection-status"><p role="status">Actualizando negocios y métricas…</p></Panel>}
          {projection === "failed" && <Panel className="ni-projection-status">
            <p role="alert">No pudimos actualizar los negocios y las métricas.</p>
            <Button size="sm" variant="outline" onClick={() => { void refreshDashboard(); }}>Actualizar panel</Button>
          </Panel>}
          <div hidden={projection !== "ready"}>
            {view === "resumen" && <DashboardSummary data={data} onClient={showClient} onCase={showCase} />}
            {view === "directorio" && <ClientDirectory clients={data.clients} onOpen={showClient} />}
            {view === "soporte" && <SupportQueue data={data} onOpen={showCase} />}
          </div>
        </main>
      </div>
    </div>
    <ClientDrawer view={drawer} client={client} item={item} cases={data.cases.filter(candidate => candidate.clientId === client?.id)}
      busy={busy} error={actionError} canReturnToClient={projection === "ready"}
      message={projection === "failed" && message ? `${message} Falta actualizar los datos del directorio.` : message}
      businessActions={item?.status === "open" && <Suspense fallback={<Skeleton height={140} radius={12} />}>
        {client && <CaseAccountEmailAction key={item.id + (item.pendingEmail?.operationId ?? "")}
          currentEmail={client.email} item={item} busy={busy}
          onRequest={body => changeAccountEmail(item.id, body.operationId, () => internalApi.requestAccountEmail(token, item.id, body))}
          onConfirm={body => changeAccountEmail(item.id, body.operationId, () => internalApi.confirmAccountEmail(token, item.id, body))} />}
        <CaseBusinessActions key={client?.email} item={item} clients={data.clients} token={token} busy={busy} onAccessError={handleAccessError}
          onApply={(caseId, action) => changeBusiness(caseId, action.operationId, () => internalApi.businessAction(token, caseId, action))}
          onRetry={(caseId, operationId) => changeBusiness(caseId, operationId, () => internalApi.retryBusinessAction(token, caseId, operationId))} />
      </Suspense>}
      onClose={() => changeDrawer(null)}
      onBack={id => changeDrawer({ type: "client", clientId: id })} onCase={showCase}
      onNew={id => changeDrawer({ type: "new", clientId: id })}
      onCreate={(body: NewCase) => { void changeCase(() => internalApi.createCase(token, body), "Caso creado.", created => showCase(created, body.clientId)); }}
      onNote={(id, note) => changeCase(() => internalApi.addNote(token, id, note), "Nota guardada.")}
      onResolve={id => { void changeCase(() => internalApi.resolve(token, id), "Caso resuelto."); }} />
  </div>;
}

export default observer(function InternalClientsPage() {
  const { view } = useParams();
  const token = superAdminSessionStore.accessToken;
  if (view !== undefined && view !== "directorio" && view !== "soporte") return <Navigate replace to={dashboardPath} />;
  const activeView = view ?? "resumen";
  return <>
    <PageMeta title={`${views[activeView].label} · Panel interno de Necto`} />
    <Dashboard key={token ?? "local"} token={token} view={activeView} />
  </>;
});
