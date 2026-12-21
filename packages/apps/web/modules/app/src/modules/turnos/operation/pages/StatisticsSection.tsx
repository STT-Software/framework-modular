import { observer } from "mobx-react-lite";
import { useState } from "react";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { CardHeading, Empty, InfoBox, PageHeading, Stat } from "@/modules/business-dashboard/public";
import { operationApi } from "../api/operationApi";
import { DemandChart, StatusBreakdown } from "../components/StatisticsCharts";
import { useRemote } from "../hooks/useRemote";
import { useReport } from "../hooks/useReport";
import { comparison, formatValue, periodLabel, rangeError, type PeriodChoice } from "../statistics";
import { operationStore } from "../stores/operation.store";
import type { Statistics } from "../types";
import "./statistics.css";

const periods = [
  ["today", "Hoy"], ["yesterday", "Ayer"], ["7d", "7 días"], ["30d", "30 días"], ["custom", "Personalizado"],
] as const;

const metrics = [
  ["created", "Emitidos", ""], ["called", "Llamados", ""], ["completed", "Completados", ""],
  ["cancelled", "Cancelados", ""], ["noShow", "Ausentes", ""], ["noShowRate", "Inasistencia", "%"],
  ["averageWaitMinutes", "Espera media", " min"], ["averageServiceMinutes", "Atención media", " min"],
] as const;

function Breakdown({ data }: { data: Statistics }) {
  const [team, setTeam] = useState(false);
  const columns = metrics.filter(([key]) => !team || key !== "created");
  const rows = team ? data.operators : data.queues;
  return <section className="nd-card nd-pad nt-breakdown">
    <CardHeading title={team ? "Atención por operador" : "Resultados por fila"}
      description={team ? "Cada turno se atribuye a quien lo llamó. Las cancelaciones previas al llamado quedan fuera." : "Los turnos se agrupan por la fila en la que se emitieron."}
      right={<div className="nd-segmented" role="group" aria-label="Desglosar por">
        <button type="button" aria-pressed={!team} onClick={() => setTeam(false)}>Filas</button>
        <button type="button" aria-pressed={team} onClick={() => setTeam(true)}>Operadores</button>
      </div>} />
    {rows.length ? <div className="nd-table-wrap">
      <table className="nd-table">
        <thead><tr>
          <th>{team ? "Operador" : "Fila"}</th>
          {columns.map(([field, label]) => <th key={field}>{label}</th>)}
        </tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>
          <td><strong>{row.name}</strong></td>
          {columns.map(([field, label, unit]) => <td key={field} data-label={label}>{formatValue(row[field], unit)}</td>)}
        </tr>)}</tbody>
      </table>
    </div> : <p className="nd-muted">Sin operadores para esta selección.</p>}
  </section>;
}

function Results({ data }: { data: Statistics }) {
  const { current, previous } = data;
  const totals = current.totals;
  const partial = current.truncated || previous.truncated;
  const change = (key: "created" | "noShowRate" | "averageWaitMinutes" | "averageServiceMinutes", unit: "" | " min" | "%" = "") =>
    partial ? "Comparación no disponible" : comparison(totals[key], previous.totals[key], unit);
  return <>
    <p className="nd-muted nt-period"><strong>{periodLabel(current.range)}</strong> · Período anterior {periodLabel(previous.range)} · {data.timezone}</p>
    {partial && <InfoBox title="Resultados parciales">
      {current.truncated ? "El período seleccionado" : "El período anterior"} supera los 20.000 turnos. Acorta el rango para comparar datos completos.
    </InfoBox>}
    <div className="nd-stat-grid">
      <Stat label="Turnos emitidos" value={formatValue(totals.created)} icon="tickets" foot={change("created")} />
      <Stat label="Inasistencia" value={formatValue(totals.noShowRate, "%")} icon="users" foot={change("noShowRate", "%")} />
      <Stat label="Espera promedio" value={formatValue(totals.averageWaitMinutes)} unit={totals.averageWaitMinutes === null ? "" : "min"} icon="clock" foot={change("averageWaitMinutes", " min")} />
      <Stat label="Atención promedio" value={formatValue(totals.averageServiceMinutes)} unit={totals.averageServiceMinutes === null ? "" : "min"} icon="activity" foot={change("averageServiceMinutes", " min")} />
    </div>
    {totals.created === 0 ? <Empty title="Sin turnos en este período" text="Prueba con otra fila o amplía el rango de fechas." /> : <>
      <div className="nt-stat-charts">
        <DemandChart data={data} />
        <StatusBreakdown totals={totals} />
      </div>
      <Breakdown data={data} />
      <p className="nd-muted nt-method">
        La inasistencia se calcula sobre los turnos llamados y su variación se expresa en puntos porcentuales (pp).
        La espera va desde la emisión hasta el llamado. La atención se mide solo en turnos completados.
      </p>
    </>}
  </>;
}

export const StatisticsSection = observer(() => {
  const [range, setRange] = useState<PeriodChoice>("7d");
  const [queueId, setQueueId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const validation = range === "custom" ? rangeError(from, to) : null;
  const filters = { ...(range === "custom" ? { from, to } : { range }), queueId: queueId || undefined };
  const key = JSON.stringify([operationStore.businessId, filters]);
  const remote = useRemote(async () => ({
    key, stats: await operationStore.run((token, _role, id) => operationApi.statistics(token, id, filters)),
  }), [key], !validation);
  const data = !validation && remote.data?.key === key ? remote.data.stats : null;
  const { download, exporting } = useReport();
  const choose = (period: PeriodChoice) => {
    if (period === "custom" && !from && !to && data) {
      setFrom(data.current.range.from);
      setTo(data.current.range.to);
    }
    setRange(period);
  };
  return <>
    <PageHeading eyebrow="TURNOS · ANÁLISIS" title="Estadísticas de turnos"
      description="Compara la demanda y los tiempos de atención con el período anterior de igual duración."
      actions={<button type="button" className="nd-primary" disabled={!data?.current.totals.created || exporting || !!remote.error}
        onClick={() => data && void download({ from: data.current.range.from, to: data.current.range.to, queueId: filters.queueId })}>
        <ArrowDownTrayIcon aria-hidden="true" />{exporting ? "Descargando…" : "Exportar CSV"}
      </button>} />
    <div id="nd-content" className="nt-statistics">
      <div className="nd-filter-bar">
        <div className="nd-segmented" role="group" aria-label="Período">
          {periods.map(([value, label]) => <button key={value} type="button" aria-pressed={range === value} onClick={() => choose(value)}>{label}</button>)}
        </div>
        <select aria-label="Filtrar por fila" value={queueId} onChange={event => setQueueId(event.target.value)}>
          <option value="">Todas las filas</option>
          {operationStore.queues.map(queue => <option key={queue.id} value={queue.id}>{queue.name}</option>)}
        </select>
        {range === "custom" && <div className="nt-dates">
          <label>Desde<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
          <label>Hasta<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
        </div>}
      </div>
      {validation ? <p role="alert" className="nd-muted">{validation}</p> : <>
        {remote.error && <InfoBox title="No se pudo actualizar el informe">{remote.error} <button className="nd-text-button" type="button" onClick={remote.reload}>Reintentar</button></InfoBox>}
        {data ? <Results key={key} data={data} /> : !remote.error && <p role="status" className="nd-muted">Cargando estadísticas…</p>}
      </>}
    </div>
  </>;
});
