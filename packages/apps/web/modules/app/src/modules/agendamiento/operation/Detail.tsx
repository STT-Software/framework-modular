import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/elements/ui/button";
import { AppDialog, CardHeading, PageHeading, toastStore } from "@/modules/business-dashboard/public";
import { AgendaApiError } from "../api";
import { MODALITIES } from "../configuration";
import { SlotFields, useSlots } from "./AppointmentForm";
import type { BookingTime, Detail as DetailData, PageContext, Status } from "./model";
import { AppointmentBadge, dateLabel, errorMessage, isSlotConflict, ResourceView, useResource } from "./shared";

const actionLabels: Partial<Record<Status, string>> = { confirmed: "Confirmar cita", completed: "Marcar completada", cancelled: "Cancelar cita", no_show: "Marcar inasistencia" };

function RecordView({ context, data, reload }: { context: PageContext; data: DetailData; reload: () => void }) {
  const navigate = useNavigate();
  const { appointment, allowedStatuses, canReschedule } = data;
  const { now, views } = context.workspace;
  const professional = context.workspace.professionals.find(item => item.id === appointment.professionalId);
  const [action, setAction] = useState<Status | "move" | null>(null);
  const [slot, setSlot] = useState<BookingTime>({ date: appointment.date >= now.date ? appointment.date : now.date, time: "", durationMinutes: appointment.durationMinutes });
  const slots = useSlots(context, appointment.professionalId, slot, appointment.id, action === "move");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [stale, setStale] = useState(false);
  const open = (target: Status | "move") => {
    setAction(target);
    setError("");
    setStale(false);
  };
  const save = async () => {
    if (!action || saving.current || stale) return;
    if (action === "move" && !slots.selected) {
      setError("Elige un horario disponible para reprogramar la cita.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "move") {
        await context.api.reschedule(appointment.id, appointment.revision, slot);
        if (context.role === "operator" && views.includes("home") && !views.includes("agenda") && !views.includes("calendar") && slot.date !== now.date) {
          navigate(context.path("home"));
          toastStore.announce("Cita reprogramada.");
          return;
        }
      } else await context.api.updateStatus(appointment.id, appointment.revision, action);
      setAction(null);
      toastStore.announce(action === "move" ? "Cita reprogramada." : "Estado de la cita actualizado.");
      reload();
    } catch (problem) {
      if (isSlotConflict(problem)) {
        setSlot(previous => ({ ...previous, time: "" }));
        slots.reload();
      }
      if (problem instanceof AgendaApiError && ["stale-appointment", "invalid-status-transition"].includes(problem.code)) setStale(true);
      setError(errorMessage(problem));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const back = views.includes("agenda") ? "agenda" : views.includes("calendar") ? "calendar" : views.includes("home") ? "home" : "create";
  const backQuery = new URLSearchParams({ date: appointment.date });
  if (professional) backQuery.set("professional", professional.id);
  return <>
    <PageHeading eyebrow="DETALLE DE CITA" title={appointment.service} description={`${appointment.clientName} · ${dateLabel(appointment.date)} · ${appointment.time}`}
      actions={<Link className="nd-secondary" to={context.path(back) + "?" + backQuery.toString()}>Volver</Link>} />
    <div className="ago-split">
      <section className="nd-card ago-panel">
        <CardHeading title="Datos de la cita" right={<AppointmentBadge status={appointment.status} />} />
        <dl className="ago-facts">
          <div><dt>Profesional</dt><dd>{professional?.name ?? "Profesional retirado"}</dd></div>
          <div><dt>Cliente</dt><dd>{appointment.clientName}</dd></div>
          <div><dt>Duración</dt><dd>{appointment.durationMinutes} min</dd></div>
          <div><dt>Modalidad</dt><dd>{MODALITIES[appointment.modality]}</dd></div>
          <div><dt>Teléfono</dt><dd><a href={`tel:${appointment.clientPhone}`}>{appointment.clientPhone}</a></dd></div>
          {appointment.notes && <div><dt>Notas</dt><dd className="ago-notes">{appointment.notes}</dd></div>}
        </dl>
      </section>
      {(allowedStatuses.length > 0 || canReschedule) && <section className="nd-card ago-panel">
        <CardHeading title="Gestionar cita" />
        <div className="ago-actions">
          {allowedStatuses.map(status => <Button key={status} variant={status === "cancelled" ? "destructive" : "outline"} onClick={() => open(status)}>{actionLabels[status]}</Button>)}
          {canReschedule && professional && <Button variant="outline" onClick={() => open("move")}>Reprogramar</Button>}
        </div>
      </section>}
    </div>
    <AppDialog open={action !== null} eyebrow="AGENDAMIENTO" title={action === "move" ? "Reprogramar cita" : action ? actionLabels[action] ?? "Actualizar cita" : ""}
      submitLabel={stale ? undefined : action === "move" ? "Guardar nueva hora" : action ? actionLabels[action] : undefined}
      description={action === "cancelled" ? "El horario quedará libre para una nueva cita." : undefined}
      danger={action === "cancelled"} busy={busy} error={error} onClose={() => { if (!saving.current) setAction(null); }} onSubmit={save}
      footerExtra={stale && <Button type="button" onClick={() => { setAction(null); reload(); }}>Actualizar cita</Button>}>
      {action === "move"
        ? <fieldset className="ago-form" disabled={busy || stale}>
            <SlotFields today={now.date} slots={slots} slot={slot} onChange={next => { setSlot(next); setError(""); }} />
          </fieldset>
        : <p>{appointment.clientName} · {dateLabel(appointment.date)} · {appointment.time}</p>}
    </AppDialog>
  </>;
}

export default function Detail({ context, id }: { context: PageContext; id: string }) {
  const resource = useResource(id, () => context.api.detail(id));
  return <ResourceView resource={resource}>{item => <RecordView key={item.appointment.revision} data={item} reload={resource.reload} context={context} />}</ResourceView>;
}
