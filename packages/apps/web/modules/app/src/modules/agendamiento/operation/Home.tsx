import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/elements/ui/button";
import { CardHeading, Icon, PageHeading, Stat } from "@/modules/business-dashboard/public";
import type { PageContext } from "./model";
import { AppointmentRows, dateLabel, ProfessionalFilter, ResourceView, useResource } from "./shared";
import { Breakdown, exportTrend, Occupancy, Trend } from "./Analytics";

export default function Home({ context }: { context: PageContext }) {
  const [professional, setProfessional] = useState("");
  const data = useResource("home", context.api.home);
  const { workspace, role } = context;
  const admin = role === "admin";
  const agendaLink = workspace.views.includes("agenda") && <Link className="nd-secondary" to={context.path("agenda")}>Ver agenda</Link>;
  return <>
    <header className={`nd-card ago-hero ${admin ? "" : "ago-hero-operator"}`}>
      <PageHeading eyebrow={admin ? workspace.businessName : "Operador de Agendamiento"}
        title={admin ? "Agendamiento" : `Hola, ${workspace.name.split(" ")[0]}`}
        description={admin ? "Consulta las citas de la jornada, la ocupación de tu equipo y los próximos horarios." : "Consulta las citas de hoy y los profesionales que tienes asignados."}
        actions={<>
          {workspace.views.includes("create") && <Link className="nd-primary" to={context.path("create")}><Icon name="plus" wrap />Agendar cita</Link>}
          {admin
            ? <Button variant="outline" className="ago-hero-secondary" disabled={!data.data?.stats} onClick={() => { if (data.data?.stats) exportTrend(data.data.stats, `citas-semanales-${data.data.today}`); }}>Exportar reporte semanal</Button>
            : agendaLink}
        </>} />
      <div className="ago-hero-art" aria-hidden="true">
        <div className="ago-hero-calendar"><Icon name="calendar" wrap /></div>
        <div className="ago-hero-check"><Icon name="check" wrap /></div>
      </div>
    </header>
    <ResourceView resource={data}>{home => {
      const rows = professional ? home.todayRows.filter(row => row.professionalId === professional) : home.todayRows;
      const active = rows.filter(row => row.status !== "cancelled");
      const next = home.upcoming.find(row => !professional || row.professionalId === professional);
      return <>
        {!admin && workspace.professionals.length > 1 && <div className="nd-card ago-panel ago-filters"><ProfessionalFilter professionals={workspace.professionals} value={professional} onChange={setProfessional} /></div>}
        <div className="nd-stat-grid ago-stat-grid">
          <Stat label="Citas hoy" value={admin ? home.appointmentsToday : active.length} icon="calendar" />
          <Stat label="Por confirmar" value={admin ? home.pending : rows.filter(row => row.status === "pending").length} icon="clock" />
          {admin
            ? <>
                <Stat label="Virtuales hoy" value={home.virtual} icon="display" />
                <Stat label="Inasistencia" value={home.noShowRate === null ? "—" : `${home.noShowRate}%`} icon="activity" foot="Últimos 7 días" />
              </>
            : <>
                <Stat label="Próxima cita" value={next?.time ?? "—"} icon="clock" foot={next?.service ?? "Sin citas próximas hoy"} />
                <Stat label="Profesionales" value={workspace.professionals.length} icon="users" foot="Asignados" />
              </>}
        </div>
        <div className={admin ? "ago-split" : undefined}>
          <section className="nd-card ago-panel">
            <CardHeading title={admin ? "Citas de la jornada" : "Tus citas de la jornada"} description={dateLabel(home.today)} right={admin && agendaLink} />
            <AppointmentRows rows={rows} context={context} showDate={false} />
          </section>
          {home.stats && <div className="ago-stack">
            <Occupancy title="Ocupación por profesional · 7 días" data={home.stats.occupancy} />
            <section className="nd-card ago-panel">
              <CardHeading title="Próximas citas" />
              <AppointmentRows rows={home.upcoming} context={context} />
            </section>
          </div>}
        </div>
        {home.stats && <div className="ago-grid">
          <Trend data={home.stats.trend} />
          <Breakdown data={home.stats} />
          {home.team.length > 0 && <section className="nd-card ago-panel">
            <CardHeading title="Actividad del equipo" description="Citas registradas por operador en los últimos 7 días." />
            <ul className="ago-breakdown">{home.team.map(operator => <li className="ago-row-head" key={operator.id}><span>{operator.name}</span><strong>{operator.count}</strong></li>)}</ul>
          </section>}
        </div>}
      </>;
    }}</ResourceView>
  </>;
}
