import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { Skeleton } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { AccessError, adminAccessStore, SessionRefreshError, SessionRefreshNotice } from "@/modules/business-access/public";
import { BusinessAppShell, Empty, toastStore, type NavItem } from "@/modules/business-dashboard/public";
import { PageMeta } from "@/shell/meta";
import { AgendaApiError } from "../api";
import { agendamientoSetupPath } from "../public";
import { operationApi } from "./api";
import Agenda from "./Agenda";
import Analytics from "./Analytics";
import AppointmentForm from "./AppointmentForm";
import Calendar from "./Calendar";
import Detail from "./Detail";
import Home from "./Home";
import { Availability, Team } from "./People";
import { errorMessage } from "./shared";
import type { PageContext, Role, View, Workspace } from "./model";
import "./operation.css";

const views: Record<View, { label: string; icon: NavItem["icon"] }> = {
  home: { label: "Inicio", icon: "grid" },
  agenda: { label: "Agenda", icon: "tickets" },
  calendar: { label: "Calendario", icon: "calendar" },
  create: { label: "Agendar cita", icon: "plus" },
  analytics: { label: "Analítica", icon: "activity" },
  availability: { label: "Disponibilidad", icon: "clock" },
  team: { label: "Equipo", icon: "users" },
};

function BookingLink({ businessId }: { businessId: string }) {
  const [manual, setManual] = useState(false);
  const link = window.location.origin + "/agendamiento/reservar/" + encodeURIComponent(businessId);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setManual(false);
      toastStore.announce("Enlace de reservas copiado.");
    } catch {
      setManual(true);
    }
  }
  return <div className="flex flex-wrap items-center justify-end gap-2">
    <Button type="button" size="sm" variant="outline" onClick={copy}>Copiar enlace de reservas</Button>
    {manual && <label className="w-full text-sm">Copia este enlace
      <input readOnly value={link} onFocus={e => e.target.select()} className="block w-full rounded-lg border p-2" />
    </label>}
  </div>;
}

function Operation({ businessId, role, section, appointmentId }: {
  businessId: string; role: Role; section: string | undefined; appointmentId: string | undefined;
}) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState<{ message: string; setupRequired: boolean; refresh?: SessionRefreshError } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const signingOut = useRef(false);
  const api = useMemo(() => operationApi(businessId, role), [businessId, role]);
  const path: PageContext["path"] = (view, id) => `/business/${role === "admin" ? "app" : "operator"}/${businessId}/agendamiento/${view}${id ? "/" + encodeURIComponent(id) : ""}`;
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!await adminAccessStore.ensureSession()) {
          if (active) navigate("/business/access", { replace: true });
          return;
        }
        const state = await api.workspace();
        if (active) setWorkspace(state);
      } catch (problem) {
        if (!active) return;
        if (problem instanceof AccessError && problem.kind === "session-expired") navigate("/business/access", { replace: true });
        else setError({ message: errorMessage(problem), refresh: problem instanceof SessionRefreshError ? problem : undefined, setupRequired: problem instanceof AgendaApiError && problem.code === "agenda-setup-required" });
      }
    }
    void load();
    return () => { active = false; };
  }, [api, attempt, navigate]);

  const retry = () => { setError(null); setAttempt(previous => previous + 1); };
  if (!workspace && error?.refresh) return <SessionRefreshNotice error={error.refresh} onRetry={retry} />;
  if (!workspace) return (
    <main className="nd-root ago-access">
      <PageMeta title="Necto · Agendamiento" />
      {error ? <Empty title="Agendamiento" text={error.message} action={<div className="ago-actions">
        <Button variant="outline" onClick={retry}>Reintentar</Button>
        <Link className="nd-primary" to={role === "admin" ? (error.setupRequired ? agendamientoSetupPath(businessId) : `/business/setup/${businessId}`) : "/business/access"}>
          {error.setupRequired && role === "admin" ? "Completar configuración" : "Volver"}
        </Link>
      </div>} /> : <div role="status" aria-label="Cargando Agendamiento"><Skeleton height={240} radius={20} /></div>}
    </main>
  );

  const allowed = role === "admin" ? [...workspace.views, "team" as const] : workspace.views;
  const first = allowed[0];
  if (!section) return <Navigate to={path(first)} replace />;
  const detail = section === "detail" && Boolean(appointmentId) && allowed.some(view => view === "agenda" || view === "calendar" || view === "home" || view === "create");
  const current = allowed.find(view => view === section);
  if (!current && !detail) return <Navigate to={path(first)} replace />;
  const context: PageContext = { api, workspace, role, path };
  const nav = allowed.map(view => ({ ...views[view], to: path(view), current: section === view || (detail && view === "agenda") }));
  const title = current ? views[current].label : "Detalle de cita";
  const signOut = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    try {
      await adminAccessStore.leave("Sesión cerrada.");
      if (adminAccessStore.error) toastStore.announce(adminAccessStore.error);
      else navigate("/business/access", { replace: true });
    } finally {
      signingOut.current = false;
    }
  };

  return (
    <BusinessAppShell
      businessId={businessId}
      businessName={workspace.businessName}
      businessSubtitle="Módulo de Agendamiento"
      navTitle="AGENDAMIENTO"
      nav={nav}
      homeLink={role === "admin" ? { label: "Mi negocio", to: `/business/app/${businessId}` } : undefined}
      businessesLink={{ label: "Negocios", to: "/business/access" }}
      logoTo={path(first)}
      person={{ name: workspace.name, email: workspace.email, roleLabel: role === "admin" ? "Administrador" : "Operador de Agendamiento", isAdmin: role === "admin" }}
      crumbs={[{ label: "Agendamiento", href: path(first) }, { label: title }]}
      settingsTo={role === "admin" ? agendamientoSetupPath(businessId, true) : undefined}
      documentTitle={`Agendamiento · ${title}`}
      onSignOut={() => void signOut()}
    >
      <div className="ago-root nd-content-enter" key={section + (appointmentId ?? "") + search}>
        <BookingLink businessId={businessId} />
        {current === "home" && <Home context={context} />}
        {current === "agenda" && <Agenda context={context} />}
        {current === "calendar" && <Calendar context={context} />}
        {current === "create" && <AppointmentForm context={context} />}
        {current === "analytics" && <Analytics context={context} />}
        {current === "availability" && <Availability context={context} businessId={businessId} />}
        {current === "team" && <Team context={context} businessId={businessId} />}
        {detail && appointmentId && <Detail context={context} id={appointmentId} />}
      </div>
    </BusinessAppShell>
  );
}

export default function OperationPage() {
  const { businessId, section, appointmentId } = useParams();
  const { pathname } = useLocation();
  const role = pathname.startsWith("/business/operator/") ? "operator" : "admin";
  if (!businessId) return <Navigate to="/business/access" replace />;
  return <Operation key={`${businessId}:${role}`} businessId={businessId} role={role} section={section} appointmentId={appointmentId} />;
}
