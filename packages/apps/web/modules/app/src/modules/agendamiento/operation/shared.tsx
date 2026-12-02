import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Skeleton } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { AccessError } from "@/modules/business-access/public";
import { Badge, Empty, Field } from "@/modules/business-dashboard/public";
import { AgendaApiError } from "../api";
import { MODALITIES, type Professional } from "../configuration";
import { STATUS_LABELS, type Appointment, type PageContext, type Status } from "./model";

const dateFormatter = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" });
export const dateLabel = (date: string) => dateFormatter.format(new Date(date + "T00:00:00Z"));
export function shiftDate(date: string, offset: number): string {
  const shifted = new Date(Date.parse(date + "T00:00:00Z") + offset * 86_400_000);
  if (shifted.getUTCFullYear() < 1) return "0001-01-01";
  if (shifted.getUTCFullYear() > 9999) return "9999-12-31";
  return shifted.toISOString().slice(0, 10);
}

export function isDate(value: string): boolean {
  const time = Date.parse(value + "T00:00:00Z");
  return value >= "0001-01-01" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function bookingPath(context: PageContext, date: string, professional = "", time = ""): string {
  const query = new URLSearchParams({ date });
  if (professional) query.set("professional", professional);
  if (time) query.set("time", time);
  return context.path("create") + "?" + query.toString();
}

export function errorMessage(error: unknown): string {
  if (error instanceof AgendaApiError) {
    switch (error.code) {
      case "agenda-setup-required": return "Termina la configuración de Agendamiento para abrir el módulo.";
      case "agenda-access-denied": return "Tu perfil no tiene acceso a esta sección de Agendamiento.";
      case "agenda-professional-not-found": return "Este profesional ya no está disponible en tu agenda.";
      case "appointment-not-found": return "La cita no está disponible en tu agenda.";
      case "appointment-overlap": return "Esa franja ya está ocupada. Elige otra hora.";
      case "agenda-invalid-slot": return "Elige una franja futura que esté dentro del horario del profesional.";
      case "agenda-open-appointments": return "Reprograma o cancela las citas abiertas antes de cambiar este horario.";
      case "agendamiento-concurrent-change": return "El horario cambió mientras lo editabas. Actualiza los horarios antes de seguir.";
      case "agenda-date-range": return "Selecciona un periodo de hasta 63 días, en orden.";
      case "stale-appointment": return "La cita cambió. Actualiza sus datos antes de continuar.";
      case "invalid-status-transition": return "La cita ya no admite ese cambio de estado.";
      default:
        if (error.status === 400) return "Revisa los campos y la fecha seleccionada.";
        if (error.status === 403 || error.status === 404) return "El acceso a este módulo no está disponible para tu cuenta.";
    }
  }
  if (error instanceof AccessError && error.kind === "session-expired") return "Vuelve a ingresar para continuar.";
  return "No pudimos completar la solicitud. Inténtalo de nuevo.";
}

export function isSlotConflict(error: unknown): boolean {
  return error instanceof AgendaApiError && (error.code === "appointment-overlap" || error.code === "agenda-invalid-slot");
}

type Resource<T> = { data: T | null; loading: boolean; error: string | null; reload: () => void };

export function useResource<T>(key: string | null, load: () => Promise<T>): Resource<T> {
  const loadRef = useRef(load);
  loadRef.current = load;
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; version: number; data: T | null; error: string | null }>();
  useEffect(() => {
    if (key === null) return;
    let active = true;
    void loadRef.current().then(
      data => { if (active) setResult({ key, version, data, error: null }); },
      (error: unknown) => { if (active) setResult({ key, version, data: null, error: errorMessage(error) }); },
    );
    return () => { active = false; };
  }, [key, version]);
  const current = result?.key === key && result.version === version ? result : null;
  return { data: current?.data ?? null, loading: key !== null && !current, error: current?.error ?? null, reload: () => setVersion(n => n + 1) };
}

export function ResourceView<T>({ resource, children }: { resource: Resource<T>; children: (data: T) => ReactNode }) {
  if (resource.loading) return <Skeleton height={180} radius={18} />;
  if (resource.error) return <Empty title="No pudimos cargar la vista" text={resource.error} action={<Button variant="outline" onClick={resource.reload}>Reintentar</Button>} />;
  return resource.data === null ? null : children(resource.data);
}

const statusColors = { pending: "amber", confirmed: "purple", completed: "green", cancelled: "red", no_show: "orange" } as const;
export function AppointmentBadge({ status }: { status: Status }) {
  return <Badge color={statusColors[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function ProfessionalFilter({ professionals, value, onChange }: { professionals: Professional[]; value: string; onChange: (value: string) => void }) {
  return <Field id="ago-professional-filter" label="Profesional">
    <select id="ago-professional-filter" value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Todos los profesionales</option>
      {professionals.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
    </select>
  </Field>;
}

export function AppointmentRows({ rows, context, showDate = true }: { rows: Appointment[]; context: PageContext; showDate?: boolean }) {
  if (!rows.length) return <Empty title="Sin citas" text="No hay citas en esta vista." inline />;
  return <ul className="ago-rows">
    {rows.map(row => {
      const line = <>
        <span className="ago-time"><strong>{row.time}</strong><small>{showDate ? dateLabel(row.date) : `${row.durationMinutes} min`}</small></span>
        <span className="ago-row-copy"><strong>{row.clientName}</strong><small>{row.service} · {context.workspace.professionals.find(person => person.id === row.professionalId)?.name ?? "Profesional retirado"}</small></span>
        <span className="ago-row-state"><AppointmentBadge status={row.status} /><small>{MODALITIES[row.modality]}</small></span>
      </>;
      return <li key={row.id}>
        <Link className="ago-appointment" to={context.path("detail", row.id)}>{line}</Link>
      </li>;
    })}
  </ul>;
}
