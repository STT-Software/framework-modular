import { useState } from "react";
import { Link } from "react-router";
import { ArrowRightIcon, CheckCircleIcon, EnvelopeIcon, LifebuoyIcon } from "@heroicons/react/24/outline";
import { Select } from "@/elements/form/select";
import { CaseRow, Empty, Panel } from "./DashboardElements";
import { dashboardPath } from "./dashboardModel";
import type { DashboardData, SupportCase } from "./internalApi";

const filters = [
  { value: "open", label: "Pendientes" },
  { value: "resolved", label: "Resueltos" },
  { value: "all", label: "Todos" },
];

export function SupportQueue({ data, onOpen }: { data: DashboardData; onOpen: (item: SupportCase) => void }) {
  const [filter, setFilter] = useState("open");
  const clients = new Map(data.clients.map(client => [client.id, client.username]));
  const open = data.cases.filter(item => item.status === "open");
  const metrics = [
    { Icon: LifebuoyIcon, label: "Casos pendientes", value: open.length, tone: "purple" },
    { Icon: EnvelopeIcon, label: "Casos de acceso abiertos", value: open.filter(item => item.type === "access").length, tone: "amber" },
    { Icon: CheckCircleIcon, label: "Casos resueltos", value: data.cases.length - open.length, tone: "green" },
  ];
  const cases = data.cases.filter(item => filter === "all" || item.status === filter);

  return (
    <div className="ni-view" aria-labelledby="ni-heading">
      <Panel className="ni-view-header">
        <div><h1 id="ni-heading" tabIndex={-1}>Bandeja de soporte</h1><p>Da seguimiento a las consultas y problemas de acceso de los SuperAdmins.</p></div>
        <Link className="ni-link-button" to={`${dashboardPath}/directorio`}>Buscar una cuenta <ArrowRightIcon aria-hidden="true" /></Link>
      </Panel>
      <div className="ni-support-metrics">
        {metrics.map(({ Icon, label, value, tone }) => (
          <Panel key={label} className="ni-metric">
            <span className={`ni-row-icon ni-tone-${tone}`}><Icon aria-hidden="true" /></span>
            <div><p>{label}</p><strong>{value}</strong></div>
          </Panel>
        ))}
      </div>
      <Panel>
        <header className="ni-panel-heading ni-support-heading">
          <h2>Casos de soporte</h2>
          <div><p className="ni-filter-label">Estado</p><Select aria-label="Estado del caso" defaultValue={filter} options={filters} onChange={setFilter} /></div>
        </header>
        {cases.length ? (
          <ul className="ni-list">{cases.map(item => <CaseRow key={item.id} item={item} name={clients.get(item.clientId)} onOpen={() => onOpen(item)} />)}</ul>
        ) : <Empty title="No hay casos en esta vista" />}
        <p className="ni-footnote" role="status">{cases.length} {cases.length === 1 ? "caso" : "casos"}</p>
      </Panel>
    </div>
  );
}
