import { useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Input } from "@/elements/form/input";
import { Button } from "@/elements/ui/button";
import { CardHeading, Empty, Field, PageHeading } from "@/modules/business-dashboard/public";
import { DURATIONS, MODALITIES } from "../configuration";
import type { Booking, BookingTime, PageContext } from "./model";
import { dateLabel, errorMessage, isDate, isSlotConflict, useResource } from "./shared";

export function useSlots(context: PageContext, professionalId: string, slot: BookingTime, appointmentId?: string, enabled = true) {
  const key = enabled && professionalId && isDate(slot.date) && slot.date >= context.workspace.now.date
    ? `${professionalId}:${slot.date}:${slot.durationMinutes}:${appointmentId ?? ""}`
    : null;
  const resource = useResource(key, () => context.api.slots(professionalId, slot.date, slot.durationMinutes, appointmentId));
  const available = resource.data?.filter(row => row.available) ?? [];
  return { ...resource, available, selected: available.some(row => row.time === slot.time) ? slot.time : "" };
}

export function SlotFields({ today, slot, slots, onChange }: {
  today: string;
  slot: BookingTime;
  slots: ReturnType<typeof useSlots>;
  onChange: (slot: BookingTime) => void;
}) {
  return <>
    <div className="ago-filters">
      <Field id="ago-book-date" label="Fecha" required>
        <input id="ago-book-date" type="date" required min={today} max="9999-12-31" value={slot.date}
          onChange={event => onChange({ ...slot, date: event.target.value, time: "" })} />
      </Field>
      <Field id="ago-book-duration" label="Duración" required>
        <select id="ago-book-duration" value={slot.durationMinutes} onChange={event => onChange({ ...slot, durationMinutes: Number(event.target.value) as BookingTime["durationMinutes"], time: "" })}>
          {DURATIONS.map(value => <option key={value} value={value}>{value} min</option>)}
        </select>
      </Field>
    </div>
    <Field id="ago-book-time" label="Horario disponible" required>
      <select id="ago-book-time" required value={slots.selected} disabled={slots.available.length === 0}
        onChange={event => onChange({ ...slot, time: event.target.value })}>
        <option value="">{slots.loading ? "Consultando disponibilidad…" : "Selecciona una hora"}</option>
        {slots.available.map(row => <option value={row.time} key={row.time}>{row.time}</option>)}
      </select>
    </Field>
    {slots.data && slots.available.length === 0 && <p role="status" className="nd-muted">No hay horas disponibles para esa fecha y duración.</p>}
    {slots.data && slot.time && !slots.selected && slots.available.length > 0 && <p role="status" className="nd-muted">La hora elegida dejó de estar disponible. Selecciona otra franja.</p>}
    {slots.error && <div className="ago-inline-error"><p role="alert">{slots.error}</p><Button type="button" size="sm" variant="outline" onClick={slots.reload}>Reintentar</Button></div>}
  </>;
}

export default function AppointmentForm({ context }: { context: PageContext }) {
  const [params] = useSearchParams();
  const requestedDate = params.get("date") ?? "";
  const requestedProfessional = params.get("professional") ?? "";
  const requestedTime = params.get("time") ?? "";
  const professionals = context.workspace.professionals;
  const today = context.workspace.now.date;
  const initialDate = isDate(requestedDate) && requestedDate >= today ? requestedDate : today;
  const linkProfessional = professionals.find(person => person.id === requestedProfessional);
  const initialProfessional = linkProfessional ?? (professionals.length === 1 ? professionals[0] : undefined);
  const [draft, setDraft] = useState<Booking>({
    ...context.workspace.defaults,
    date: initialDate,
    time: linkProfessional && initialDate === requestedDate && /^\d{2}:\d{2}$/.test(requestedTime) ? requestedTime : "",
    professionalId: initialProfessional?.id ?? "",
    clientName: "", clientPhone: "", service: initialProfessional?.specialty ?? "", notes: "",
  });
  const requestId = useRef<string | null>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Awaited<ReturnType<PageContext["api"]["create"]>> | null>(null);
  const slots = useSlots(context, draft.professionalId, draft, undefined, !created);
  const change = (patch: Partial<Booking>) => {
    setDraft(previous => ({ ...previous, ...patch }));
    requestId.current = null;
    setError(null);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving.current || !slots.selected) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      requestId.current ??= crypto.randomUUID();
      setCreated(await context.api.create(draft, requestId.current));
    } catch (issue) {
      if (isSlotConflict(issue)) {
        change({ time: "" });
        slots.reload();
      }
      setError(errorMessage(issue));
    }
    finally { saving.current = false; setBusy(false); }
  };
  const updateSlot = (slot: BookingTime) => change({ date: slot.date, time: slot.time, durationMinutes: slot.durationMinutes });
  const back = context.workspace.views.includes("agenda") ? "agenda"
    : context.workspace.views.includes("calendar") ? "calendar" : context.workspace.views.includes("home") ? "home" : null;
  const backQuery = new URLSearchParams({ date: draft.date });
  if (draft.professionalId) backQuery.set("professional", draft.professionalId);
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title={created ? "Cita registrada" : "Agendar cita"} description={created ? `${created.clientName} · ${dateLabel(created.date)} · ${created.time}` : "Selecciona un profesional y una franja disponible."} />
    {created ? <section className="nd-card ago-panel ago-actions">
      <Link className="nd-primary" to={context.path("detail", created.id)}>Ver cita</Link>
      <Button variant="outline" onClick={() => { change({ clientName: "", clientPhone: "", time: "", notes: "" }); setCreated(null); }}>Agendar otra cita</Button>
    </section> : professionals.length === 0 ? <Empty title="Sin profesionales disponibles" text="Para agendar una cita necesitas un profesional asignado." />
    : <form className="nd-card ago-panel ago-form" onSubmit={event => void submit(event)}>
      <CardHeading title="Datos de la cita" />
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
        <SlotFields today={today} slot={draft} slots={slots} onChange={updateSlot} />
        <Field id="ago-book-modality" label="Modalidad" required>
          <select id="ago-book-modality" value={draft.modality} onChange={e => change({ modality: e.target.value as Booking["modality"] })}>
            {Object.entries(MODALITIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </Field>
        <Field id="ago-book-notes" label="Notas"><textarea id="ago-book-notes" rows={3} maxLength={500} value={draft.notes} onChange={e => change({ notes: e.target.value })} /></Field>
        {error && <p className="nd-error" role="alert">{error}</p>}
      </fieldset>
      <div className="ago-actions ago-form-actions">
        {back && <Link className="nd-secondary" to={context.path(back) + "?" + backQuery.toString()}>Volver {back === "agenda" ? "a la agenda" : back === "calendar" ? "al calendario" : "al inicio"}</Link>}
        <Button type="submit" loading={busy} disabled={!slots.selected}>Guardar cita</Button>
      </div>
    </form>}
  </>;
}
