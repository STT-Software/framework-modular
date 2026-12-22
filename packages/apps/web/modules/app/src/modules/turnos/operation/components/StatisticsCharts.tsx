import { useState } from "react";
import { CardHeading } from "@/modules/business-dashboard/public";
import { formatValue, hourLabel, shortDay } from "../statistics";
import type { Statistics, StatisticsPeriod } from "../types";

const statuses = [
  ["completed", "Completados", "var(--nd-green)"], ["attending", "En atención", "var(--nd-purple)"],
  ["waiting", "En espera", "var(--nd-blue)"], ["noShow", "Ausentes", "var(--nd-orange)"],
  ["cancelled", "Cancelados", "var(--nd-faint)"],
] as const;

export function StatusBreakdown({ totals }: { totals: StatisticsPeriod["totals"] }) {
  let start = 0;
  const segments = statuses.map(([key, , color]) => {
    const end = start + 100 * totals[key] / (totals.created || 1);
    const segment = color + " " + start + "% " + end + "%";
    start = end;
    return segment;
  });
  return <section className="nd-card nd-pad nt-states">
    <CardHeading title="Estado de los turnos" description="Según el estado actual de cada turno emitido." />
    <div className="nt-states-content">
      <div className="nt-donut" style={{ background: totals.created ? "conic-gradient(" + segments.join(", ") + ")" : "var(--nd-border)" }}>
        <div><strong>{formatValue(totals.completionRate, "%")}</strong>Completados</div>
      </div>
      <ul>{statuses.map(([key, label, color]) => <li key={key}>
        <i style={{ background: color }} />{label}<strong>{formatValue(totals[key])}</strong>
      </li>)}</ul>
    </div>
  </section>;
}

export function DemandChart({ data }: { data: Statistics }) {
  const { current, previous } = data;
  const [byDay, setByDay] = useState(false);
  const [selection, setSelection] = useState<number | null>(null);
  const daily = byDay && current.range.days > 1;
  const comparison = !current.truncated && !previous.truncated;
  const points = daily ? current.daily.map(({ day, created }, index) => ({
    label: shortDay(day), before: shortDay(previous.daily[index].day), value: created, prior: previous.daily[index].created,
  })) : current.hourly.map(({ hour, created }, index) => ({
    label: hourLabel(hour), before: hourLabel(hour), value: created, prior: previous.hourly[index].created,
  }));
  const peak = points.reduce((best, item, index) => item.value > points[best].value ? index : best, 0);
  const maximum = Math.max(1, ...points.map(item => comparison ? Math.max(item.value, item.prior) : item.value));
  const active = selection !== null && selection < points.length ? selection : peak;
  const selected = points[active];
  const interval = Math.ceil(points.length / 5);
  const change = (day: boolean) => { setByDay(day); setSelection(null); };
  return <section className="nd-card nd-pad nt-demand">
    <CardHeading title="Demanda de turnos"
      description={points[peak].value ? (daily ? "Día con más turnos" : "Hora pico") + " · " + points[peak].label + " · " + formatValue(points[peak].value) + " emitidos" : "Sin turnos emitidos en el período."}
      right={current.range.days > 1 && <div className="nd-segmented" role="group" aria-label="Agrupar turnos">
        <button type="button" aria-pressed={!daily} onClick={() => change(false)}>Hora</button>
        <button type="button" aria-pressed={daily} onClick={() => change(true)}>Día</button>
      </div>} />
    <div className="nt-plot-scroll">
      <div className="nt-plot" style={{ minWidth: points.length * 10 }}>
        {points.map(({ label, value, prior, before }, i) =>
          <button type="button" key={label} aria-pressed={i === active}
            aria-label={`${label}, ${value} emitidos` + (comparison ? `, antes ${before}, ${prior} emitidos` : "")}
            onFocus={() => setSelection(i)} onMouseEnter={() => setSelection(i)} onClick={() => setSelection(i)}>
            <i style={{ height: value * 100 / maximum + "%" }} />
            {comparison && <i style={{ height: prior * 100 / maximum + "%" }} />}
            {i % interval === 0 && i < points.length - 1 && <span>{label}</span>}
          </button>
        )}
      </div>
    </div>
    <div className="nt-chart-values" aria-live="polite">
      <span><i />{selected.label} · <strong>{formatValue(selected.value)}</strong></span>
      {comparison && <span><i />Anterior{daily && " · " + selected.before} · <strong>{formatValue(selected.prior)}</strong></span>}
    </div>
  </section>;
}
