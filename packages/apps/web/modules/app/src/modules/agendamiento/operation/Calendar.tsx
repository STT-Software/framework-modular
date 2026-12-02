import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/elements/ui/button";
import { Badge, CardHeading, PageHeading } from "@/modules/business-dashboard/public";
import type { PageContext } from "./model";
import { AppointmentRows, bookingPath, dateLabel, isDate, ProfessionalFilter, ResourceView, shiftDate, useResource } from "./shared";

const weekday = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const monthLabel = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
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
        <Link className="nd-secondary" key={slot.time} to={bookingPath(context, date, professionalId, slot.time)}>
          {slot.time}
        </Link>
      ))}</div> : <p className="nd-muted">No quedan horas disponibles en esta jornada.</p>}
    </div>;
  }}</ResourceView>;
}

export default function Calendar({ context }: { context: PageContext }) {
  const [params] = useSearchParams();
  const today = context.workspace.now.date;
  const requestedDay = params.get("date") ?? "";
  const requestedProfessional = params.get("professional") ?? "";
  const [selected, setSelected] = useState(isDate(requestedDay) ? requestedDay : today);
  const [mode, setMode] = useState<"month" | "day">("month");
  const [professional, setProfessional] = useState(context.workspace.professionals.some(person => person.id === requestedProfessional) ? requestedProfessional : "");
  const first = selected.slice(0, 7) + "-01";
  const month = new Date(first + "T00:00:00Z");
  const last = new Date(month);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const until = last.toISOString().slice(0, 10);
  const from = mode === "month" ? first : selected;
  const to = mode === "month" ? until : selected;
  const data = useResource(`${from}:${to}:${professional}`, () => context.api.list("calendar", { from, to, professionalId: professional || undefined }));
  const shift = (by: -1 | 1) => {
    if (mode === "day") setSelected(shiftDate(selected, by));
    else {
      const next = new Date(month);
      next.setUTCMonth(next.getUTCMonth() + by);
      if (next.getUTCFullYear() >= 1 && next.getUTCFullYear() <= 9999) setSelected(next.toISOString().slice(0, 10));
    }
  };
  const dayOffset = (month.getUTCDay() + 6) % 7;
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Calendario" description="Consulta las citas y la disponibilidad de cada jornada."
      actions={context.workspace.views.includes("create") && <Link className="nd-primary" to={bookingPath(context, selected >= today ? selected : today, professional)}>Agendar cita</Link>} />
    <div className="nd-card ago-panel ago-filters">
      <ProfessionalFilter professionals={context.workspace.professionals} value={professional} onChange={setProfessional} />
      <div className="ago-actions">
        <button type="button" className={mode === "month" ? "nd-primary" : "nd-secondary"} aria-pressed={mode === "month"} onClick={() => setMode("month")}>Mes</button>
        <button type="button" className={mode === "day" ? "nd-primary" : "nd-secondary"} aria-pressed={mode === "day"} onClick={() => setMode("day")}>Día</button>
        <Button variant="outline" onClick={() => setSelected(today)}>Hoy</Button>
      </div>
    </div>
    <ResourceView resource={data}>{rows => {
      const visibleRows = rows.filter(row => row.date === selected);
      const title = mode === "month" ? monthLabel.format(month) : dateLabel(selected);
      const counts = new Map<string, number>();
      rows.forEach(row => counts.set(row.date, (counts.get(row.date) ?? 0) + 1));
      return <div className={mode === "month" ? "ago-split" : undefined}>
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
              return <button key={date} type="button" aria-current={date === today ? "date" : undefined} aria-pressed={selected === date} onClick={() => setSelected(date)} aria-label={`${dateLabel(date)}, ${count} ${count === 1 ? "cita" : "citas"}`}>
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
          </div>} />
          <AppointmentRows rows={visibleRows} context={context} showDate={false} />
        </section>}
      </div>;
    }}</ResourceView>
  </>;
}
