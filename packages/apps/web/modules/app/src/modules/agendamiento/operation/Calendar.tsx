import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/elements/ui/button";
import { Badge, CardHeading, PageHeading } from "@/modules/business-dashboard/public";
import type { PageContext } from "./model";
import { AppointmentRows, dateLabel, ProfessionalFilter, ResourceView, shiftDate, useResource } from "./shared";

const weekday = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const monthLabel = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
const monthOffset = (first: string, offset: number) => {
  const date = new Date(first + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
};

function DaySlots({ context, date, professional }: { context: PageContext; date: string; professional: string }) {
  const canCreate = context.workspace.views.includes("create");
  const professionalId = professional || (context.workspace.professionals.length === 1 ? context.workspace.professionals[0].id : "");
  const duration = context.workspace.defaults.durationMinutes;
  const resource = useResource(canCreate && professionalId && date >= context.workspace.now.date ? `${professionalId}:${date}:${duration}` : null,
    () => context.api.slots(professionalId, date, duration));
  if (!canCreate || date < context.workspace.now.date) return null;
  if (!professionalId) return <p className="nd-muted">Selecciona un profesional para ver sus horas disponibles.</p>;
  return <ResourceView resource={resource}>{slots => {
    const available = slots.filter(slot => slot.available);
    return <div className="ago-day-slots">
      <CardHeading title="Horas disponibles" description={`Citas de ${duration} min`} />
      {available.length ? <div className="ago-actions">{available.map(slot => (
        <Link className="nd-secondary" key={slot.time} to={context.path("create") + "?" + new URLSearchParams({ date, professional: professionalId, time: slot.time })}>
          {slot.time}
        </Link>
      ))}</div> : <p className="nd-muted">No quedan horas disponibles en esta jornada.</p>}
    </div>;
  }}</ResourceView>;
}

export default function Calendar({ context }: { context: PageContext }) {
  const today = context.workspace.now.date;
  const [selected, setSelected] = useState(today);
  const [mode, setMode] = useState<"month" | "day">("month");
  const [professional, setProfessional] = useState("");
  const first = selected.slice(0, 7) + "-01";
  const until = shiftDate(monthOffset(first, 1), -1);
  const from = mode === "month" ? first : selected;
  const to = mode === "month" ? until : selected;
  const data = useResource(`${from}:${to}:${professional}`, () => context.api.list("calendar", { from, to, professionalId: professional || undefined }));
  const shift = (by: number) => setSelected(mode === "month" ? monthOffset(first, by) : shiftDate(selected, by));
  const dayOffset = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Calendario" description="Consulta citas y abre el detalle de cada jornada." />
    <div className="nd-card ago-panel ago-filters">
      <ProfessionalFilter professionals={context.workspace.professionals} value={professional} onChange={setProfessional} />
      <div className="ago-actions">
        <Button variant={mode === "month" ? "primary" : "outline"} onClick={() => setMode("month")}>Mes</Button>
        <Button variant={mode === "day" ? "primary" : "outline"} onClick={() => setMode("day")}>Día</Button>
        <Button variant="outline" onClick={() => setSelected(today)}>Hoy</Button>
      </div>
    </div>
    <ResourceView resource={data}>{rows => {
      const visibleRows = rows.filter(row => row.date === selected);
      const title = mode === "month" ? monthLabel.format(new Date(first + "T00:00:00Z")) : dateLabel(selected);
      const counts = new Map<string, number>();
      rows.filter(row => row.status !== "cancelled").forEach(row => counts.set(row.date, (counts.get(row.date) ?? 0) + 1));
      return <>
        <section className="nd-card ago-panel">
          <CardHeading title={title} right={<div className="ago-actions">
            <Button size="sm" variant="outline" onClick={() => shift(-1)}>Anterior</Button>
            <Button size="sm" variant="outline" onClick={() => shift(1)}>Siguiente</Button>
          </div>} />
          {mode === "month" ? <div className="ago-calendar" aria-label="Calendario del mes">
            {weekday.map(day => <span className="ago-weekday" key={day}>{day}</span>)}
            {Array.from({ length: dayOffset }, (_, i) => <span key={`pad-${i}`} />)}
            {Array.from({ length: Number(until.slice(-2)) }, (_, index) => {
              const date = shiftDate(first, index);
              const count = counts.get(date) ?? 0;
              return <button key={date} type="button" aria-pressed={selected === date} onClick={() => setSelected(date)} onDoubleClick={() => setMode("day")} aria-label={`${dateLabel(date)}, ${count} citas`}>
                <span>{index + 1}</span>{count > 0 && <Badge color="purple">{count}</Badge>}
              </button>;
            })}
          </div> : <>
            <AppointmentRows rows={visibleRows} context={context} showDate={false} />
            <DaySlots context={context} date={selected} professional={professional} />
          </>}
        </section>
        {mode === "month" && <section className="nd-card ago-panel">
          <CardHeading title={dateLabel(selected)} right={<div className="ago-actions">
            <Button variant="ghost" onClick={() => setMode("day")}>Ver día</Button>
            {context.workspace.views.includes("create") && selected >= today && <Link className="nd-text-button" to={context.path("create") + `?date=${selected}`}>Agendar cita</Link>}
          </div>} />
          <AppointmentRows rows={visibleRows} context={context} showDate={false} />
        </section>}
      </>;
    }}</ResourceView>
  </>;
}
