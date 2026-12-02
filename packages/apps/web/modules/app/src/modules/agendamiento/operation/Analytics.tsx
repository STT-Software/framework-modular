import { useState } from "react";
import { Button } from "@/elements/ui/button";
import { downloadBlob } from "@/modules/businesses";
import { Badge, CardHeading, Field, LineChart, PageHeading, Stat } from "@/modules/business-dashboard/public";
import { STATUS_LABELS, type DateFilter, type Insights, type PageContext } from "./model";
import { isDate, ProfessionalFilter, ResourceView, shiftDate, useResource } from "./shared";

const chartDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });

export function exportTrend(stats: Insights, filename: string) {
  const rows = ["Fecha,Citas", ...stats.trend.map(row => `${row.date},${row.count}`)];
  downloadBlob(new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }), filename + ".csv");
}

export function Occupancy({ data, title = "Ocupación por profesional" }: { data: Insights["occupancy"]; title?: string }) {
  return <section className="nd-card ago-panel">
    <CardHeading title={title} />
    {data.length === 0 && <p className="nd-muted">Sin profesionales disponibles.</p>}
    <ul className="ago-breakdown">
      {data.map(person => <li key={person.id}>
        <div className="ago-row-head"><strong>{person.name}</strong><span>{person.percentage === null ? "Sin horario" : `${person.percentage}%`}</span></div>
        <meter min={0} max={100} value={Math.min(person.percentage ?? 0, 100)} aria-label={`Ocupación de ${person.name}`} />
        <small>{person.bookedMinutes} min agendados · {person.capacity} min disponibles</small>
      </li>)}
    </ul>
  </section>;
}

export function Trend({ data }: { data: Insights["trend"] }) {
  const spacing = Math.max(1, Math.ceil(data.length / 7));
  return <section className="nd-card ago-panel">
    <CardHeading title="Citas por día" />
    <LineChart values={data.map(row => row.count)} labels={data.map((row, i) => i % spacing === 0 ? chartDate.format(new Date(row.date + "T00:00:00Z")) : "")} title="Citas por día" />
  </section>;
}

export function Breakdown({ data }: { data: Insights }) {
  const total = Math.max(1, data.total);
  return <section className="nd-card ago-panel">
    <CardHeading title="Estado de las citas" />
    <ul className="ago-breakdown">
      {data.statuses.map(row => <li key={row.status}>
        <div className="ago-row-head"><strong>{STATUS_LABELS[row.status]}</strong><span>{row.count}</span></div>
        <meter min={0} max={total} value={row.count} aria-label={STATUS_LABELS[row.status]} />
      </li>)}
    </ul>
    <div className="ago-badges"><Badge color="purple">{data.virtual} virtuales</Badge><Badge color="blue">{data.inPerson} presenciales</Badge></div>
  </section>;
}

export default function Analytics({ context }: { context: PageContext }) {
  const { now, professionals } = context.workspace;
  const [filter, setFilter] = useState<DateFilter>({ from: shiftDate(now.date, -29), to: now.date });
  const ready = isDate(filter.from) && isDate(filter.to);
  const valid = ready && filter.from <= filter.to && filter.from >= shiftDate(filter.to, -62);
  const query = valid ? JSON.stringify(filter) : null;
  const data = useResource(query, () => context.api.insights(filter));
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Analítica" description={context.role === "admin" ? "Actividad del módulo en el periodo seleccionado." : "Actividad de los profesionales que tienes asignados."}
      actions={<Button variant="outline" disabled={!data.data} onClick={() => { if (data.data) exportTrend(data.data, `citas-${filter.from}-${filter.to}`); }}>Exportar citas por día (CSV)</Button>} />
    <div className="nd-card ago-panel ago-filters">
      <ProfessionalFilter professionals={professionals} value={filter.professionalId ?? ""} onChange={professionalId => setFilter({ ...filter, professionalId: professionalId || undefined })} />
      <Field id="ago-from" label="Desde"><input id="ago-from" type="date" value={filter.from} onChange={e => setFilter({ ...filter, from: e.target.value })} /></Field>
      <Field id="ago-to" label="Hasta"><input id="ago-to" type="date" value={filter.to} onChange={e => setFilter({ ...filter, to: e.target.value })} /></Field>
    </div>
    {!valid && <p role="status" className="nd-muted">{ready ? "Selecciona un periodo de hasta 63 días, en orden." : "Selecciona las fechas de inicio y fin del periodo."}</p>}
    <ResourceView resource={data}>{insights => <>
      <div className="nd-stat-grid ago-stat-grid">
        <Stat label="Citas" value={insights.total} icon="calendar" foot="En el periodo" />
        <Stat label="Completadas" value={insights.statuses.find(row => row.status === "completed")?.count ?? 0} icon="check" foot="Atención efectiva" />
        <Stat label="Clientes" value={insights.clients} icon="users" foot="Con citas completadas" />
        <Stat label="Clientes recurrentes" value={insights.returning} icon="refresh" foot="Con dos o más citas completadas" />
      </div>
      <div className="ago-split">
        <Trend data={insights.trend} />
        <div className="ago-stack">
          <Breakdown data={insights} />
          <Occupancy data={insights.occupancy} />
        </div>
      </div>
    </>}</ResourceView>
  </>;
}
