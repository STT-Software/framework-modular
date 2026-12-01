import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/elements/ui/button";
import { PageHeading } from "@/modules/business-dashboard/public";
import type { PageContext, Status } from "./model";
import { STATUS_LABELS } from "./model";
import { AppointmentRows, dateLabel, ProfessionalFilter, ResourceView, shiftDate, useResource } from "./shared";

export default function Agenda({ context }: { context: PageContext }) {
  const today = context.workspace.now.date;
  const [day, setDay] = useState(today);
  const [professional, setProfessional] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const until = shiftDate(day, 6);
  const data = useResource(`${day}:${professional}`, () => context.api.list("agenda", { from: day, to: until, professionalId: professional || undefined }));
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Agenda" description={`Citas del ${dateLabel(day)} al ${dateLabel(until)}.`}
      actions={context.workspace.views.includes("create") && <Link className="nd-primary" to={context.path("create")}>Agendar cita</Link>} />
    <div className="nd-card ago-panel ago-filters">
      <ProfessionalFilter professionals={context.workspace.professionals} value={professional} onChange={setProfessional} />
      <label className="nd-field" htmlFor="ago-agenda-start"><span>Inicio de la semana</span><input id="ago-agenda-start" type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} /></label>
      <label className="nd-field" htmlFor="ago-state"><span>Estado</span><select id="ago-state" value={status} onChange={e => setStatus(e.target.value as Status | "")}>
        <option value="">Todos</option>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <Button variant="outline" onClick={() => setDay(today)}>Esta semana</Button>
    </div>
    <section className="nd-card ago-panel">
      <ResourceView resource={data}>{rows => <AppointmentRows rows={status ? rows.filter(row => row.status === status) : rows} context={context} />}</ResourceView>
    </section>
  </>;
}
