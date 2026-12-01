import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/elements/ui/button";
import { downloadBlob } from "@/modules/businesses";
import { CardHeading, Icon, PageHeading, Stat } from "@/modules/business-dashboard/public";
import type { Insights, PageContext } from "./model";
import { AppointmentRows, dateLabel, ProfessionalFilter, ResourceView, useResource } from "./shared";
import { Breakdown, Occupancy, Trend } from "./Analytics";

function exportReport(stats: Insights, today: string) {
  const rows = ["Fecha,Citas", ...stats.trend.map(row => `${row.date},${row.count}`)];
  downloadBlob(new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8" }), `citas-semanales-${today}.csv`);
}

export default function Home({ context }: { context: PageContext }) {
  const [professional, setProfessional] = useState("");
  const data = useResource("home", context.api.home);
  const { workspace, role } = context;
  const admin = role === "admin";
  return <>
    <PageHeading eyebrow={admin ? "AGENDAMIENTO · RESUMEN" : "AGENDAMIENTO · MI JORNADA"} title={admin ? "Inicio de Agendamiento" : `Hola, ${workspace.name.split(" ")[0]}`}
      description={admin ? `Resumen del ${dateLabel(workspace.now.date)} en la hora de ${workspace.timezone}.` : `Consulta las citas de hoy, ${dateLabel(workspace.now.date)}, de tus profesionales asignados.`}
      actions={<>
        {data.data?.stats && <Button variant="outline" onClick={() => data.data?.stats && exportReport(data.data.stats, data.data.today)}>Exportar reporte</Button>}
        {workspace.views.includes("create") && <Link className="nd-primary" to={context.path("create")}><Icon name="plus" wrap />Agendar cita</Link>}
      </>} />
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
            : <Stat label="Próxima cita" value={next?.time ?? "—"} icon="clock" foot={next?.service ?? "Sin citas próximas hoy"} />}
        </div>
        <div className="ago-grid">
          <section className="nd-card ago-panel">
            <CardHeading title={admin ? "Próximas citas" : "Citas de hoy"} right={workspace.views.includes("agenda") && <Link className="nd-text-button" to={context.path("agenda")}>Ver agenda</Link>} />
            <AppointmentRows rows={admin ? home.upcoming : rows} context={context} showDate={admin} />
          </section>
          {home.stats && <Occupancy title="Ocupación por profesional · 7 días" data={home.stats.occupancy} />}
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
