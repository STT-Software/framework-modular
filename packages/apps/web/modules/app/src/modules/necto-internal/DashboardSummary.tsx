import { Link } from "react-router";
import { isModuleAvailable } from "@/config/moduleAvailability";
import {
  ArrowRightIcon, BuildingOffice2Icon, CheckIcon, ChevronRightIcon, ClockIcon,
  EnvelopeIcon, LifebuoyIcon, Squares2X2Icon, UserPlusIcon,
} from "@heroicons/react/24/outline";
import { Empty, Panel } from "./DashboardElements";
import { clientStage, dashboardPath, daysSince, followUp, inPeriod } from "./dashboardModel";
import type { ClientSummary, DashboardData, SupportCase } from "./internalApi";

const activation = [
  { id: "registered", label: "Registro", Icon: UserPlusIcon, matches: () => true },
  { id: "onboarding", label: "Onboarding completo", Icon: CheckIcon, matches: (client: ClientSummary) => client.onboardingCompleted },
  { id: "business", label: "Primer negocio", Icon: BuildingOffice2Icon, matches: (client: ClientSummary) => client.businesses.length > 0 },
  { id: "ready", label: "Primer módulo listo", Icon: Squares2X2Icon, matches: (client: ClientSummary) => clientStage(client) === "ready" },
];

const trackedModules = [
  { id: "agendamiento", name: "Agendamiento" },
  { id: "pedidos", name: "Pedidos" },
  { id: "turnos", name: "Turnos" },
].filter(module => isModuleAvailable(module.id));

export function matchesMilestone(client: ClientSummary, id: string) {
  return activation.find(milestone => milestone.id === id)?.matches(client) ?? true;
}

function Progress({ count, total }: { count: number; total: number }) {
  return <span className="ni-track" aria-hidden="true"><i style={{ width: `${Math.round(count * 100 / Math.max(1, total))}%` }} /></span>;
}

export function DashboardSummary({ data, onClient, onCase }: {
  data: DashboardData;
  onClient: (client: ClientSummary) => void;
  onCase: (item: SupportCase) => void;
}) {
  const now = Date.now();
  const cohort = data.clients.filter(client => inPeriod(client.createdAt, 30, now));
  const activeBusinesses = data.clients.flatMap(client => client.businesses).filter(business => business.active);
  const clientLookup = new Map(data.clients.map(client => [client.id, client]));
  const openCases = data.cases.filter(item => item.status === "open");
  const openCaseClients = new Set(openCases.map(item => item.clientId));
  const cases = openCases.map(item => ({
    key: item.id,
    name: clientLookup.get(item.clientId)?.username ?? "Cuenta no disponible",
    detail: item.subject,
    date: item.createdAt,
    Icon: item.type === "access" ? EnvelopeIcon : LifebuoyIcon,
    tone: item.type === "access" ? "amber" : "purple",
    action: () => onCase(item),
    actionLabel: "Abrir caso",
  }));
  const waiting = data.clients.flatMap(client => {
    const reason = followUp(client);
    if (!reason || daysSince(client.createdAt, now) < 7 || openCaseClients.has(client.id)) return [];
    return [{ key: client.id, name: client.username, detail: reason, date: client.createdAt, Icon: ClockIcon,
      tone: "blue", action: () => onClient(client), actionLabel: "Ver ficha" }];
  }).sort((a, b) => a.date.localeCompare(b.date));
  const attention = [...cases, ...waiting];

  return (
    <div className="ni-view" aria-labelledby="ni-heading">
      <header className="ni-overview-heading">
        <h1 id="ni-heading" tabIndex={-1}>Clientes de Necto</h1>
        <p>Consulta cómo avanzan las cuentas nuevas y quién necesita ayuda.</p>
        <Link className="ni-link-button ni-primary" to={`${dashboardPath}/directorio`}>
          Ver directorio <ArrowRightIcon aria-hidden="true" />
        </Link>
      </header>
      <div className="ni-summary-layout">
        <Panel>
          <header className="ni-panel-heading">
            <div><h2>Requieren atención</h2><p>Casos abiertos y cuentas que necesitan seguimiento.</p></div>
            <Link className="ni-link-button" to={`${dashboardPath}/soporte`}>Ver soporte <ChevronRightIcon aria-hidden="true" /></Link>
          </header>
          {attention.length ? (
            <ul className="ni-list ni-attention-list">
              {attention.slice(0, 8).map(({ key, name, detail, Icon, tone, date, action, actionLabel }) => {
                const age = daysSince(date, now);
                return (
                  <li key={key}>
                    <button type="button" className="ni-list-row ni-attention-row" onClick={action}>
                      <span className={`ni-row-icon ni-tone-${tone}`}><Icon aria-hidden="true" /></span>
                      <span className="ni-row-copy"><strong>{name}</strong><small>{detail}</small></span>
                      <time dateTime={date}>{age < 1 ? "Hoy" : age === 1 ? "Hace 1 día" : `Hace ${age} días`}</time>
                      <span className="ni-row-action">{actionLabel}<ChevronRightIcon aria-hidden="true" /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <Empty title="Todo al día">No hay cuentas ni casos pendientes de seguimiento.</Empty>}
          <p className="ni-footnote"><ClockIcon aria-hidden="true" /> Seguimiento de activación desde el séptimo día del registro.</p>
        </Panel>
        <div className="ni-insights">
          <Panel>
            <header className="ni-panel-heading"><div><h2>Activación</h2><p>Cuentas registradas en los últimos 30 días.</p></div></header>
            <ol className="ni-activation">
              {activation.map(({ id, label, Icon, matches }) => {
                const count = cohort.filter(matches).length;
                return (
                  <li key={id}>
                    <Link to={`${dashboardPath}/directorio?periodo=30&hito=${id}`}>
                      <span className="ni-activation-label"><Icon aria-hidden="true" />{label}</span>
                      <span className="ni-chart-number"><strong>{count}</strong><small>{Math.round(count * 100 / Math.max(1, cohort.length))} %</small></span>
                      <Progress count={count} total={cohort.length} />
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Panel>
          <Panel>
            <header className="ni-panel-heading"><div><h2>Módulos listos</h2><p>Negocios activos con la base y el módulo configurados.</p></div></header>
            <ul className="ni-module-progress">
              {trackedModules.map(module => {
                const count = activeBusinesses.filter(business => business.baseReady && business.modules.some(item => item.id === module.id && item.ready)).length;
                return <li key={module.id}><span>{module.name}</span><Progress count={count} total={activeBusinesses.length} /><strong>{count}</strong></li>;
              })}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
