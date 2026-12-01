import { Link } from "react-router";
import { Badge, CardHeading, Empty, PageHeading, initials } from "@/modules/business-dashboard/public";
import { agendamientoSetupPath } from "../public";
import { DAYS, PERMISSIONS, WEEK } from "../configuration";
import type { PageContext } from "./model";
import { ResourceView, useResource } from "./shared";

export function Availability({ context, businessId }: { context: PageContext; businessId: string }) {
  const data = useResource("availability", context.api.availability);
  return <>
    <PageHeading eyebrow="AGENDAMIENTO" title="Disponibilidad" description="Horarios semanales y duración de los bloques por profesional."
      actions={context.role === "admin" && <Link className="nd-primary" to={agendamientoSetupPath(businessId) + "/professionals"}>Editar profesionales</Link>} />
    <ResourceView resource={data}>{professionals => professionals.length ? <div className="ago-grid">{professionals.map(person => (
      <section className="nd-card ago-panel" key={person.id}>
        <CardHeading title={person.name} description={person.specialty} right={<Badge color="purple">{person.slotMinutes} min por bloque</Badge>} />
        <dl className="ago-facts">{WEEK.map(day => <div key={day}><dt>{DAYS[day]}</dt><dd>{person.availability.find(item => item.day === day)?.ranges.map(range => range.start + " – " + range.end).join(" · ") ?? "Sin atención"}</dd></div>)}</dl>
      </section>
    ))}</div> : <Empty title="Sin profesionales" text="Todavía no hay horarios para mostrar." />}</ResourceView>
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
