import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/elements/ui/button";
import { AppDialog, CardHeading, PageHeading, toastStore } from "@/modules/business-dashboard/public";
import { MODALITIES } from "../configuration";
import { SlotFields } from "./AppointmentForm";
import type { BookingTime, Detail as DetailData, PageContext, Status } from "./model";
import { AppointmentBadge, dateLabel, errorMessage, ResourceView, useResource } from "./shared";

const actionLabels: Partial<Record<Status, string>> = { confirmed: "Confirmar cita", completed: "Marcar completada", cancelled: "Cancelar cita", no_show: "Marcar inasistencia" };

function RecordView({ context, data, reload }: { context: PageContext; data: DetailData; reload: () => void }) {
  const navigate = useNavigate();
  const { appointment, allowedStatuses, canReschedule } = data;
  const professional = context.workspace.professionals.find(item => item.id === appointment.professionalId);
  const [action, setAction] = useState<Status | "move" | null>(null);
  const [slot, setSlot] = useState<BookingTime>({ date: appointment.date >= context.workspace.now.date ? appointment.date : context.workspace.now.date, time: "", durationMinutes: appointment.durationMinutes });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = (target: Status | "move") => {
    setAction(target);
    setError("");
  };
  const save = async () => {
    if (!action || busy || (action === "move" && (!slot.time || !slot.date))) return;
    setBusy(true);
    setError("");
    try {
      if (action === "move") {
        await context.api.reschedule(appointment.id, appointment.revision, slot);
        if (context.role === "operator" && !context.workspace.views.includes("agenda") && !context.workspace.views.includes("calendar") && slot.date !== context.workspace.now.date) {
          navigate(context.path("home"));
          toastStore.announce("Cita reprogramada.");
          return;
        }
      } else await context.api.updateStatus(appointment.id, appointment.revision, action);
      setAction(null);
      toastStore.announce(action === "move" ? "Cita reprogramada." : "Estado de la cita actualizado.");
      reload();
    } catch (problem) { setError(errorMessage(problem)); }
    finally { setBusy(false); }
  };
  const back = context.workspace.views.includes("agenda") ? "agenda" : context.workspace.views.includes("calendar") ? "calendar" : "home";
  return <>
    <PageHeading eyebrow="AGENDAMIENTO · CITA" title={appointment.clientName} description={`${dateLabel(appointment.date)} · ${appointment.time} · ${appointment.durationMinutes} min`}
      actions={<Link className="nd-secondary" to={context.path(back)}>Volver</Link>} />
    <div className="ago-grid">
      <section className="nd-card ago-panel">
        <CardHeading title="Datos de la cita" right={<AppointmentBadge status={appointment.status} />} />
        <dl className="ago-facts">
          <div><dt>Profesional</dt><dd>{professional?.name ?? "Profesional retirado"}</dd></div>
          <div><dt>Servicio</dt><dd>{appointment.service}</dd></div>
          <div><dt>Modalidad</dt><dd>{MODALITIES[appointment.modality]}</dd></div>
          <div><dt>Teléfono</dt><dd><a href={`tel:${appointment.clientPhone}`}>{appointment.clientPhone}</a></dd></div>
          {appointment.notes && <div><dt>Notas</dt><dd>{appointment.notes}</dd></div>}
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
      submitLabel={action === "move" ? "Guardar nueva hora" : action ? actionLabels[action] : undefined}
      description={action === "cancelled" ? "El horario quedará libre para una nueva cita." : undefined}
      danger={action === "cancelled"} busy={busy} error={error} onClose={() => { if (!busy) setAction(null); }} onSubmit={save}>
      {action === "move"
        ? <SlotFields context={context} professionalId={appointment.professionalId} slot={slot} onChange={next => { setSlot(next); setError(""); }} appointmentId={appointment.id} />
        : <p>{appointment.clientName} · {dateLabel(appointment.date)} · {appointment.time}</p>}
    </AppDialog>
  </>;
}

export default function Detail({ context, id }: { context: PageContext; id: string }) {
  const resource = useResource(id, () => context.api.detail(id));
  return <ResourceView resource={resource}>{item => <RecordView key={item.appointment.revision} data={item} reload={resource.reload} context={context} />}</ResourceView>;
}
