import { type ReactNode } from "react";
import { NectoLogo } from "@/brand/NectoLogo";
import { Card } from "@/elements/ui/card";
import {
  dashboardAppointments,
  dashboardMetrics,
  dashboardView,
  demoModules,
  landingModules,
  platformOrders,
  platformWeek,
  type LandingViewId,
} from "./previewData";
import { useLoopMotion, useSelectionMotion } from "./useLandingMotion";
import "./product-preview.css";

const productViews = [dashboardView, ...landingModules];
const sidebarViews = productViews;
const metricMarks = ["●", "↗", "◆"];

function DemoMark() {
  return <span className="lp-preview-mark"><NectoLogo variant="mark" width={18} height={18} /></span>;
}

const chartSource = "/images/landing/platform/grafico-actividad.svg";

function ActivityChart() {
  const chart = useLoopMotion<HTMLDivElement>(.15);

  return (
    <div ref={chart} className="lp-preview-widget lp-preview-chart">
      <div className="lp-preview-widget-heading">
        <strong>Actividad</strong>
        <small>Últimos 7 días</small>
      </div>
      <img
        data-motion-target
        width={498}
        height={172}
        loading="lazy"
        src={chartSource}
        alt=""
        decoding="async"
      />
      <svg className="lp-preview-chart-line" viewBox="0 0 498.421 172.344" preserveAspectRatio="none" fill="none">
        <use href={`${chartSource}#Vector_2`} />
      </svg>
    </div>
  );
}

function DashboardFrame({ view }: { view: LandingViewId }) {
  const content = useSelectionMotion<HTMLDivElement>(view);
  const descriptor = productViews.find(({ id }) => id === view) ?? dashboardView;
  const module = view === "dashboard" ? null : demoModules[view];
  const metrics = module?.metrics ?? dashboardMetrics;
  const ModuleIcon = descriptor.icon;
  const activeSidebarIndex = Math.max(0, sidebarViews.findIndex(({ id }) => id === view));

  return (
    <div className="lp-preview-window">
      <div className="lp-preview-dashboard">
        <div className="lp-preview-sidebar">
          <DemoMark />
          <div className="lp-preview-sidebar-items">
            {sidebarViews.map(({ id, icon: Icon }, index) => (
              <span data-current={index === activeSidebarIndex} key={id}><Icon /></span>
            ))}
          </div>
        </div>
        <div key={view} ref={content} className="lp-preview-dashboard-content">
          <div className="lp-preview-dashboard-heading">
            <div>
              <small>{module?.description ?? "Vista general"}</small>
              <strong>{module?.heading ?? "Hola, Camila"}</strong>
            </div>
            <span className="lp-preview-profile">C</span>
          </div>
          <div className="lp-preview-metrics">
            {metrics.map(({ label, tone, value }, index) => (
              <Card className="lp-preview-metric" key={label}>
                <span className="lp-preview-token" data-tone={tone}>{module ? <ModuleIcon /> : metricMarks[index]}</span>
                <span><strong>{value}</strong><small>{label}</small></span>
              </Card>
            ))}
          </div>
          {module ? (
            <div className="lp-preview-widgets">
              <div className="lp-preview-widget">
                <strong>{module.listTitle}</strong>
                {module.rows.map(({ name, detail, status, tone }) => (
                  <div className="lp-preview-module-row" key={name}>
                    <span className="lp-preview-token" data-tone={tone}><ModuleIcon /></span>
                    <span><strong>{name}</strong><small>{detail}</small></span>
                    <span className="lp-preview-badge" data-tone={tone}>{status}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="lp-preview-widgets lp-preview-widgets--dashboard">
              <ActivityChart />
              <div className="lp-preview-widget">
                <strong>Próximas citas</strong>
                <ul className="lp-preview-appointment-list">
                  {dashboardAppointments.map(({ name, time, tone }) => (
                    <li data-tone={tone} key={time}><strong>{time}</strong><small>{name}</small></li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewWindow({ title, className, children }: { title: string; className: string; children: ReactNode }) {
  return (
    <div className={`lp-preview-float lp-preview-mini-window ${className}`}>
      <div className="lp-preview-mini-heading">
        <span className="lp-preview-window-dots"><i /><i /><i /></span>
        <strong>{title}</strong>
      </div>
      {children}
    </div>
  );
}

function PlatformDetails() {
  return (
    <div className="lp-preview-platform-floats">
      <PreviewWindow title="Pedidos" className="lp-preview-platform-orders">
        <div className="lp-preview-mini-content">
          {platformOrders.map(({ number, status, amount }) => (
            <div className="lp-preview-mini-order" key={number}>
              <span className="lp-preview-token" data-tone="coral" />
              <div><strong>Pedido {number}</strong><small>{status}</small></div>
              <strong>{amount}</strong>
            </div>
          ))}
        </div>
      </PreviewWindow>
      <PreviewWindow title="Agenda" className="lp-preview-platform-agenda">
        <div className="lp-preview-mini-content">
          <div className="lp-preview-mini-week">
            {platformWeek.map(({ day, date }) => (
              <div key={date}><strong>{day}</strong><span data-current={date === "14"}>{date}</span></div>
            ))}
          </div>
          <div className="lp-preview-mini-event" data-tone="coral">10:30 · Reunión comercial</div>
          <div className="lp-preview-mini-event" data-tone="cyan">14:00 · Seguimiento</div>
        </div>
      </PreviewWindow>
      <PreviewWindow title="Conversaciones" className="lp-preview-platform-chat">
        <div className="lp-preview-mini-content">
          <div className="lp-preview-mini-message">Hola, ¿tienen disponibilidad?</div>
          <div className="lp-preview-mini-message" data-own="true">¡Sí! Te comparto los horarios.</div>
          <small>Escribiendo…</small>
        </div>
      </PreviewWindow>
    </div>
  );
}

export function ProductPreview({ view = "dashboard", variant }: {
  view?: LandingViewId;
  variant: "ecosystem" | "platform";
}) {
  const label = productViews.find(({ id }) => id === view)?.label ?? dashboardView.label;

  return (
    <figure className={`lp-preview lp-preview--${variant}`} data-preview-view={view} role="img" aria-label={`Vista ilustrativa de ${label} con datos de ejemplo`}>
      <div className="lp-preview-scene" aria-hidden="true">
        <DashboardFrame view={view} />
        {variant === "platform" && <PlatformDetails />}
      </div>
    </figure>
  );
}
