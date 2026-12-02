import { useRef, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/elements/ui/button";
import { AppDialog, Badge, CardHeading, Empty, PageHeading, initials, toastStore } from "@/modules/business-dashboard/public";
import { AgendaApiError } from "../api";
import { normalizeProfessionalHours, ProfessionalHoursFields, type ProfessionalHours } from "../components/ProfessionalHoursFields";
import { agendamientoSetupPath } from "../public";
import { DAYS, PERMISSIONS, WEEK, type Professional } from "../configuration";
import type { PageContext } from "./model";
import { errorMessage, ResourceView, useResource } from "./shared";

function HoursEditor({ context, professional, revision, onClose, onRefresh }: {
  context: PageContext;
  professional: Professional;
  revision: number;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [hours, setHours] = useState<ProfessionalHours>(professional);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const save = async () => {
    if (saving.current || stale) return;
    const normalized = normalizeProfessionalHours(hours);
    if (!normalized) {
      setError("Añade al menos un bloque válido. Las horas de un día deben estar en orden y sin cruces.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await context.api.updateAvailability(professional.id, revision, normalized);
      toastStore.announce("Horario actualizado.");
      onRefresh();
    } catch (problem) {
      setStale(problem instanceof AgendaApiError && problem.code === "agendamiento-concurrent-change");
      setError(errorMessage(problem));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return <AppDialog open wide title="Editar horario" eyebrow="DISPONIBILIDAD" description={professional.name}
    submitLabel={stale ? undefined : "Guardar horario"} busy={busy} error={error}
    onClose={() => { if (!saving.current) onClose(); }} onSubmit={save}
    footerExtra={stale && <Button type="button" onClick={onRefresh}>Actualizar horarios</Button>}>
    <fieldset disabled={busy || stale}>
      <ProfessionalHoursFields value={hours} onChange={next => { setHours(next); setError(""); }} />
    </fieldset>
  </AppDialog>;
}

export function Availability({ context, businessId }: { context: PageContext; businessId: string }) {
  const data = useResource("availability", context.api.availability);
  const [editing, setEditing] = useState<Professional | null>(null);
  const refresh = () => { setEditing(null); data.reload(); };
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Disponibilidad" description="Horarios semanales y duración de los bloques por profesional."
      actions={context.role === "admin" && <Link className="nd-primary" to={agendamientoSetupPath(businessId) + "/professionals"}>Editar profesionales</Link>} />
    <ResourceView resource={data}>{({ professionals, revision }) => professionals.length ? <>
      <div className="ago-grid">{professionals.map(person => (
      <section className="nd-card ago-panel" key={person.id}>
        <div className="ago-person"><span className="ago-avatar" aria-hidden="true">{initials(person.name)}</span><CardHeading title={person.name} description={person.specialty} /></div>
        <dl className="ago-facts">{WEEK.map(day => <div key={day}><dt>{DAYS[day]}</dt><dd>{person.availability.find(item => item.day === day)?.ranges.map(range => range.start + " – " + range.end).join(" · ") ?? "Sin atención"}</dd></div>)}</dl>
        <div className="ago-actions ago-form-actions">
          <Badge color="purple">{person.slotMinutes} min por bloque</Badge>
          <button type="button" className="nd-secondary" onClick={() => setEditing(person)} aria-label={`Editar horario de ${person.name}`}>Editar horario</button>
        </div>
      </section>
      ))}</div>
      {editing && <HoursEditor key={editing.id} context={context} professional={editing} revision={revision} onClose={() => setEditing(null)} onRefresh={refresh} />}
    </> : <Empty title="Sin profesionales" text="Todavía no hay horarios para mostrar." />}</ResourceView>
  </>;
}

export function Team({ context, businessId }: { context: PageContext; businessId: string }) {
  const data = useResource("team", context.api.team);
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Equipo" description="Operadores y agendas asignadas."
      actions={<Link className="nd-primary" to={agendamientoSetupPath(businessId) + "/operators"}>Gestionar operadores</Link>} />
    <ResourceView resource={data}>{team => team.length ? <div className="ago-grid">{team.map(member => (
      <section className="nd-card ago-panel" key={member.id}>
        <div className="ago-person"><span className="ago-avatar" aria-hidden="true">{initials(member.name)}</span><CardHeading title={member.name} description={member.email} right={<Badge color={member.active ? "green" : "amber"}>{member.active ? "Activo" : "Inactivo"}</Badge>} /></div>
        <dl className="ago-facts">
          <div><dt>Profesionales</dt><dd>{context.workspace.professionals.filter(person => member.professionalIds.includes(person.id)).map(person => person.name).join(", ")}</dd></div>
          <div><dt>Vistas</dt><dd>{member.permissions.filter(permission => permission !== "chats").map(permission => PERMISSIONS[permission]).join(", ") || "Sin vistas operativas"}</dd></div>
        </dl>
      </section>
    ))}</div> : <Empty title="Sin operadores" text="Puedes asignar operadores desde la configuración de Agendamiento." />}</ResourceView>
  </>;
}
