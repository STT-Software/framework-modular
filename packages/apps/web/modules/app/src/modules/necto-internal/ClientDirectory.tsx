import { useState } from "react";
import { useSearchParams } from "react-router";
import { isModuleAvailable } from "@/config/moduleAvailability";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon } from "@heroicons/react/20/solid";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { Avatar, Badge, Empty, IconButton, Panel, StageBadge } from "./DashboardElements";
import { matchesMilestone } from "./DashboardSummary";
import { clientModules, clientStage, clientStages, dateLabel, inPeriod, normalize } from "./dashboardModel";
import type { ClientSummary } from "./internalApi";

const pageSize = 6;
const allStages = [{ value: "all", label: "Todas las etapas" }, ...Object.entries(clientStages).map(([value, stage]) => ({ value, label: stage.label }))];
const periods = [{ value: "all", label: "Todas las fechas" }, ...[7, 30, 90].map(days => ({ value: String(days), label: `Últimos ${days} días` }))];
const milestoneOptions = [
  { value: "registered", label: "Hito: registro" },
  { value: "onboarding", label: "Hito: onboarding completo" },
  { value: "business", label: "Hito: primer negocio" },
  { value: "ready", label: "Hito: primer módulo listo" },
];

function DirectoryFilter({ id, label, value, options, onChange }: {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return <div>
    <Label htmlFor={id}>{label}</Label>
    <div className="ni-select-field">
      <select id={id} value={value} onChange={event => onChange(event.target.value)}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDownIcon aria-hidden="true" />
    </div>
  </div>;
}

export function ClientDirectory({ clients, onOpen }: { clients: ClientSummary[]; onOpen: (client: ClientSummary) => void }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const stage = params.get("etapa") ?? "all";
  const requestedModule = params.get("modulo");
  const moduleId = requestedModule && isModuleAvailable(requestedModule) ? requestedModule : "all";
  const period = params.get("periodo") ?? "all";
  const milestone = params.get("hito") ?? "";
  const oldestFirst = params.get("orden") === "antiguos";
  const now = Date.now();
  const selectStage = milestone ? `hito-${milestone}` : stage;
  const stageOptions = [...allStages, ...milestoneOptions.map(option => ({ ...option, value: `hito-${option.value}` }))];
  const filtered = clients.filter(client =>
    (!search || normalize(`${client.username} ${client.email}`).includes(normalize(search))) &&
    (stage === "all" || clientStage(client) === stage) &&
    (moduleId === "all" || client.businesses.some(business => business.modules.some(module => module.id === moduleId))) &&
    (period === "all" || inPeriod(client.createdAt, Number(period), now)) &&
    matchesMilestone(client, milestone),
  ).sort((a, b) => oldestFirst ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
  const moduleOptions = [...new Map(clients.flatMap(clientModules).map(module => [module.id, module.name])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], "es")).map(([value, label]) => ({ value, label }));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const requestedPage = Number(params.get("pagina"));
  const page = Number.isInteger(requestedPage) ? Math.min(totalPages, Math.max(1, requestedPage)) : 1;
  const offset = (page - 1) * pageSize;
  const countLabel = filtered.length > 1
    ? `${offset + 1}–${Math.min(offset + pageSize, filtered.length)} de ${filtered.length} cuentas`
    : filtered.length === 1 ? "1 cuenta" : "0 cuentas";

  function setFilters(changes: Record<string, string>, inPlace = false) {
    const next = new URLSearchParams(params);
    if (!("pagina" in changes)) next.delete("pagina");
    for (const [key, value] of Object.entries(changes)) {
      if (!value || value === "all") next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: inPlace });
  }

  return (
    <div className="ni-view" aria-labelledby="ni-heading">
      <Panel className="ni-view-header">
        <div><h1 id="ni-heading" tabIndex={-1}>Directorio de SuperAdmins</h1><p>Abre una ficha para revisar negocios, módulos y casos de soporte.</p></div>
      </Panel>
      <Panel className="ni-directory">
        <header className="ni-panel-heading">
          <h2>Cuentas registradas</h2>
          {(search || stage !== "all" || moduleId !== "all" || period !== "all" || milestone) && (
            <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setParams({}); }}>Limpiar filtros</Button>
          )}
        </header>
        <div className="ni-filters">
          <div className="ni-search-field">
            <Label htmlFor="ni-directory-search">Buscar por usuario o correo</Label>
            <div><MagnifyingGlassIcon aria-hidden="true" /><Input id="ni-directory-search" type="search" placeholder="Buscar" maxLength={254} value={search} onChange={event => { setSearch(event.target.value); if (params.has("pagina")) setFilters({}, true); }} /></div>
          </div>
          <DirectoryFilter id="ni-stage" label="Etapa o hito" value={selectStage} options={stageOptions} onChange={value =>
            value.startsWith("hito-") ? setFilters({ hito: value.slice(5), etapa: "" }) : setFilters({ etapa: value, hito: "" })} />
          <DirectoryFilter id="ni-module" label="Módulo" value={moduleId} options={[{ value: "all", label: "Todos los módulos" }, ...moduleOptions]} onChange={value => setFilters({ modulo: value })} />
          <DirectoryFilter id="ni-period" label="Fecha de registro" value={period} options={periods} onChange={value => setFilters({ periodo: value })} />
        </div>
        {filtered.length ? (
          <div className="ni-table-wrap">
            <table className="ni-table">
              <thead><tr><th scope="col">Cuenta</th><th scope="col" aria-sort={oldestFirst ? "ascending" : "descending"}>
                <button type="button" className="ni-sort" onClick={() => setFilters({ orden: oldestFirst ? "" : "antiguos" })}>
                  Registro {oldestFirst ? <ArrowUpIcon aria-hidden="true" /> : <ArrowDownIcon aria-hidden="true" />}
                </button>
              </th><th scope="col">Etapa actual</th><th scope="col">Negocios</th><th scope="col">Módulos habilitados</th><th scope="col">Ficha</th></tr></thead>
              <tbody>{filtered.slice(offset, offset + pageSize).map(client => (
                <tr key={client.id}>
                  <td><div className="ni-person"><Avatar name={client.username} /><span><strong>{client.username}</strong><small>{client.email}</small><span className="ni-mobile-stage"><StageBadge client={client} /></span></span></div></td>
                  <td><time dateTime={client.createdAt}>{dateLabel(client.createdAt)}</time></td>
                  <td><StageBadge client={client} /></td>
                  <td>{client.businesses.length}</td>
                  <td><div className="ni-cell-badges">{clientModules(client).map(module => <Badge key={module.id} tone="neutral">{module.name}</Badge>)}</div></td>
                  <td><button type="button" className="ni-table-action" onClick={() => onOpen(client)} aria-label={`Ver ficha de ${client.username}`}>Ver ficha <ChevronRightIcon aria-hidden="true" /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <Empty title={clients.length ? "Sin resultados" : "Sin cuentas registradas"}>{clients.length ? "Prueba otra búsqueda o limpia los filtros." : "Las cuentas verificadas aparecerán aquí."}</Empty>}
        <footer className="ni-directory-bottom">
          <p role="status">{countLabel}</p>
          {totalPages > 1 && <nav className="ni-pagination" aria-label="Páginas del directorio">
            <IconButton label="Página anterior" onClick={() => setFilters({ pagina: String(page - 1) })} disabled={page === 1}><ChevronLeftIcon aria-hidden="true" /></IconButton>
            <span>Página {page} de {totalPages}</span>
            <IconButton label="Página siguiente" onClick={() => setFilters({ pagina: String(page + 1) })} disabled={page === totalPages}><ChevronRightIcon aria-hidden="true" /></IconButton>
          </nav>}
        </footer>
      </Panel>
    </div>
  );
}
