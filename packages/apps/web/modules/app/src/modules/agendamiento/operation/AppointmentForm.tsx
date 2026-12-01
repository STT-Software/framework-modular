import { useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Input } from "@/elements/form/input";
import { Button } from "@/elements/ui/button";
import { Field, PageHeading } from "@/modules/business-dashboard/public";
import { DURATIONS, MODALITIES } from "../configuration";
import type { Booking, BookingTime, PageContext } from "./model";
import { dateLabel, errorMessage, useResource } from "./shared";

export function SlotFields({ context, professionalId, slot, onChange, appointmentId }: {
  context: PageContext;
  professionalId: string;
  slot: BookingTime;
  onChange: (slot: BookingTime) => void;
  appointmentId?: string;
}) {
  const key = professionalId && slot.date ? `${professionalId}:${slot.date}:${slot.durationMinutes}:${appointmentId ?? ""}` : null;
  const slots = useResource(key, () => context.api.slots(professionalId, slot.date, slot.durationMinutes, appointmentId));
  return <>
    <div className="ago-filters">
      <Field id="ago-book-date" label="Fecha" required>
        <input id="ago-book-date" type="date" required min={context.workspace.now.date} value={slot.date}
          onChange={event => onChange({ ...slot, date: event.target.value, time: "" })} />
      </Field>
      <Field id="ago-book-duration" label="Duración" required>
        <select id="ago-book-duration" value={slot.durationMinutes} onChange={event => onChange({ ...slot, durationMinutes: Number(event.target.value) as BookingTime["durationMinutes"], time: "" })}>
          {DURATIONS.map(value => <option key={value} value={value}>{value} min</option>)}
        </select>
      </Field>
    </div>
    <Field id="ago-book-time" label="Hora" required>
      <select id="ago-book-time" required value={slot.time} disabled={slots.loading || !slots.data}
        onChange={event => onChange({ ...slot, time: event.target.value })}>
        <option value="">{slots.loading ? "Consultando disponibilidad…" : "Selecciona una hora"}</option>
        {slots.data?.map(row => <option value={row.time} key={row.time} disabled={!row.available}>{row.time}{row.available ? "" : " · No disponible"}</option>)}
      </select>
    </Field>
    {slots.data && !slots.data.some(row => row.available) && <p role="status" className="nd-muted">No hay horas disponibles para esa fecha y duración.</p>}
    {slots.error && <div className="ago-inline-error"><p role="alert">{slots.error}</p><Button type="button" size="sm" variant="outline" onClick={slots.reload}>Reintentar</Button></div>}
  </>;
}

export default function AppointmentForm({ context }: { context: PageContext }) {
  const [params] = useSearchParams();
  const requestedDate = params.get("date") ?? "";
  const requestedProfessional = params.get("professional") ?? "";
  const requestedTime = params.get("time") ?? "";
  const professionals = context.workspace.professionals;
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate >= context.workspace.now.date ? requestedDate : context.workspace.now.date;
  const initialProfessional = professionals.find(person => person.id === requestedProfessional) ?? (professionals.length === 1 ? professionals[0] : undefined);
  const [draft, setDraft] = useState<Booking>({
    ...context.workspace.defaults,
    date: initialDate,
    time: initialProfessional && /^\d{2}:\d{2}$/.test(requestedTime) ? requestedTime : "",
    professionalId: initialProfessional?.id ?? "",
    clientName: "", clientPhone: "", service: initialProfessional?.specialty ?? "", notes: "",
  });
  const requestId = useRef<string | null>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Awaited<ReturnType<PageContext["api"]["create"]>> | null>(null);
  const change = (patch: Partial<Booking>) => {
    setDraft(previous => ({ ...previous, ...patch }));
    requestId.current = null;
    setError(null);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving.current || !draft.time) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    requestId.current ??= crypto.randomUUID();
    try { setCreated(await context.api.create(draft, requestId.current)); }
    catch (issue) { setError(errorMessage(issue)); }
    finally { saving.current = false; setBusy(false); }
  };
  const canViewDetail = (date: string) => context.workspace.views.includes("agenda") || context.workspace.views.includes("calendar")
    || (date === context.workspace.now.date && context.workspace.views.includes("home"));
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title={created ? "Cita registrada" : "Agendar cita"} description={created ? `${created.clientName} · ${dateLabel(created.date)} · ${created.time}` : "Selecciona un profesional y una franja disponible."} />
    {created ? <section className="nd-card ago-panel ago-actions">
      {canViewDetail(created.date) && <Link className="nd-primary" to={context.path("detail", created.id)}>Ver cita</Link>}
      <Button variant="outline" onClick={() => { change({ clientName: "", clientPhone: "", time: "", notes: "" }); setCreated(null); }}>Agendar otra cita</Button>
    </section> : <form className="nd-card ago-panel ago-form" onSubmit={event => void submit(event)}>
      <fieldset className="ago-form" disabled={busy}>
        <div className="ago-filters">
          <Field id="ago-book-professional" label="Profesional" required>
            <select id="ago-book-professional" required value={draft.professionalId} onChange={event => {
              const chosen = professionals.find(person => person.id === event.target.value);
              change({ professionalId: event.target.value, service: chosen?.specialty ?? "", time: "" });
            }}>
              <option value="">Selecciona un profesional</option>
              {professionals.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </Field>
          <Field id="ago-book-service" label="Servicio" required><Input id="ago-book-service" required maxLength={120} value={draft.service} onChange={e => change({ service: e.target.value })} /></Field>
          <Field id="ago-client-name" label="Nombre del cliente" required><Input id="ago-client-name" required maxLength={120} value={draft.clientName} onChange={e => change({ clientName: e.target.value })} /></Field>
          <Field id="ago-client-phone" label="Teléfono" required><Input id="ago-client-phone" type="tel" required maxLength={25} value={draft.clientPhone} onChange={e => change({ clientPhone: e.target.value })} /></Field>
        </div>
        <SlotFields context={context} professionalId={draft.professionalId} slot={draft} onChange={change} />
        <Field id="ago-book-modality" label="Modalidad" required>
          <select id="ago-book-modality" value={draft.modality} onChange={e => change({ modality: e.target.value as Booking["modality"] })}>
            {Object.entries(MODALITIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </Field>
        <Field id="ago-book-notes" label="Notas"><textarea id="ago-book-notes" rows={3} maxLength={500} value={draft.notes} onChange={e => change({ notes: e.target.value })} /></Field>
        {error && <p className="nd-error" role="alert">{error}</p>}
      </fieldset>
      <div className="ago-actions"><Button type="submit" loading={busy} disabled={!draft.time}>Agendar cita</Button></div>
    </form>}
  </>;
}
