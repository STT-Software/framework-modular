import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Input } from "@/elements/form/input";
import { Button } from "@/elements/ui/button";
import { CardHeading, Field, PageHeading } from "@/modules/business-dashboard/public";
import type { PageContext, Status } from "./model";
import { STATUS_LABELS } from "./model";
import { AppointmentRows, bookingPath, dateLabel, isDate, ProfessionalFilter, ResourceView, shiftDate, useResource } from "./shared";

const searchText = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export default function Agenda({ context }: { context: PageContext }) {
  const [params] = useSearchParams();
  const today = context.workspace.now.date;
  const requestedDay = params.get("date") ?? "";
  const requestedProfessional = params.get("professional") ?? "";
  const [day, setDay] = useState(isDate(requestedDay) ? requestedDay : today);
  const [professional, setProfessional] = useState(context.workspace.professionals.some(person => person.id === requestedProfessional) ? requestedProfessional : "");
  const [status, setStatus] = useState<Status | "">("");
  const [search, setSearch] = useState("");
  const query = searchText(search);
  const until = shiftDate(day, 6);
  const data = useResource(`${day}:${professional}`, () => context.api.list("agenda", { from: day, to: until, professionalId: professional || undefined }));
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Agenda" description="Consulta y gestiona las citas por profesional."
      actions={context.workspace.views.includes("create") && <Link className="nd-primary" to={bookingPath(context, day >= today ? day : today, professional)}>Agendar cita</Link>} />
    <div className="nd-card ago-panel ago-filters">
      <ProfessionalFilter professionals={context.workspace.professionals} value={professional} onChange={setProfessional} />
      <Field id="ago-agenda-start" label="Inicio de la semana"><input id="ago-agenda-start" type="date" value={day} onChange={e => { if (isDate(e.target.value)) setDay(e.target.value); }} /></Field>
      <Field id="ago-state" label="Estado"><select id="ago-state" value={status} onChange={e => setStatus(e.target.value as Status | "")}>
        <option value="">Todos</option>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <Field id="ago-agenda-search" label="Buscar cita"><Input id="ago-agenda-search" type="search" value={search} placeholder="Nombre, servicio o teléfono" onChange={event => setSearch(event.target.value)} /></Field>
    </div>
    <section className="nd-card ago-panel">
      <CardHeading title={`Del ${dateLabel(day)} al ${dateLabel(until)}`} right={<div className="ago-actions">
        <Button size="sm" variant="outline" onClick={() => setDay(shiftDate(day, -7))}>Semana anterior</Button>
        <Button size="sm" variant="outline" onClick={() => setDay(today)}>Hoy</Button>
        <Button size="sm" variant="outline" onClick={() => setDay(shiftDate(day, 7))}>Semana siguiente</Button>
      </div>} />
      <ResourceView resource={data}>{rows => <AppointmentRows
        rows={rows.filter(row => (!status || row.status === status) && (!query || [row.clientName, row.service, row.clientPhone].some(value => searchText(value).includes(query))))}
        context={context} />}</ResourceView>
    </section>
  </>;
}
