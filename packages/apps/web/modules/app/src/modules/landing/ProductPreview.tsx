import { type ReactNode } from "react";
import {
  ArrowLeftIcon,
  ArrowTrendingUpIcon,
  ChatBubbleOvalLeftIcon,
  CheckIcon,
  EllipsisHorizontalIcon,
  MagnifyingGlassIcon,
  PaperAirplaneIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { Card } from "@/elements/ui/card";
import {
  dashboardAppointments,
  dashboardMetrics,
  dashboardView,
  demoModules,
  landingModules,
  platformOrders,
  platformWeek,
  sampleMessages,
  sampleThreads,
  type LandingViewId,
} from "./previewData";
import { useEntrance, useSelectionMotion } from "./useLandingMotion";
import "./product-preview.css";

const productViews = [dashboardView, ...landingModules];
const sidebarViews = productViews.slice(0, 5);
const metricMarks = ["●", "↗", "◆"];

function DemoMark() {
  return <span className="lp-preview-mark">N</span>;
}

const chartSource = "/images/landing/platform/grafico-actividad.svg";

function ActivityChart({ trace }: { trace: boolean }) {
  const chart = useEntrance<HTMLImageElement>(.15, { enabled: trace });

  return (
    <div className="lp-preview-widget lp-preview-chart">
      <div className="lp-preview-widget-heading">
        <strong>Actividad</strong>
        <small>Últimos 7 días</small>
      </div>
      <img
        ref={chart}
        width={498}
        height={172}
        loading="lazy"
        src={chartSource}
        alt=""
        decoding="async"
      />
      {trace && (
        <svg className="lp-preview-chart-line" viewBox="0 0 498.421 172.344" preserveAspectRatio="none" fill="none">
          <use href={`${chartSource}#Vector_2`} />
        </svg>
      )}
    </div>
  );
}

function DashboardFrame({ view, overview }: { view: LandingViewId; overview: boolean }) {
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
            {sidebarViews.map(({ id }, index) => (
              <span data-current={index === activeSidebarIndex} key={id} />
            ))}
          </div>
        </div>
        <div key={view} ref={content} className="lp-preview-dashboard-content">
          <div className="lp-preview-dashboard-heading">
            <div>
              <small>{module?.description ?? "Vista general"}</small>
              <strong>{module?.heading ?? "Hola, Camila"}</strong>
            </div>
            <span className="lp-preview-profile" />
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
              <ActivityChart trace={overview} />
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

function OverviewDetails() {
  return (
    <>
      <div className="lp-preview-float lp-preview-overview-status">
        <span className="lp-preview-status-dot" />
        <div><strong>Todo al día</strong><small>Operación conectada</small></div>
      </div>
      <div className="lp-preview-float lp-preview-overview-growth">
        <span className="lp-preview-token" data-tone="coral"><ArrowTrendingUpIcon /></span>
        <div><strong>+32%</strong><small>Productividad</small></div>
      </div>
    </>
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

export function ProductPreview({ view = "dashboard", variant = "overview" }: {
  view?: LandingViewId;
  variant?: "overview" | "ecosystem" | "platform";
}) {
  const label = productViews.find(({ id }) => id === view)?.label ?? dashboardView.label;

  return (
    <figure className={`lp-preview lp-preview--${variant}`} data-preview-view={view} role="img" aria-label={`Vista ilustrativa de ${label} con datos de ejemplo`}>
      <div className="lp-preview-scene" aria-hidden="true">
        <DashboardFrame view={view} overview={variant === "overview"} />
        {variant === "overview" && <OverviewDetails />}
        {variant === "platform" && <PlatformDetails />}
      </div>
    </figure>
  );
}

function WhatsAppThreads() {
  return (
    <div className="lp-preview-thread-list">
      <div className="lp-preview-thread-heading">
        <div><strong>Bandeja de entrada</strong><small>3 conversaciones activas</small></div>
        <span className="lp-preview-chat-action">⌁</span>
      </div>
      <div className="lp-preview-thread-search"><MagnifyingGlassIcon /> Buscar conversación</div>
      <div className="lp-preview-thread-tabs"><strong>Todas 3</strong><strong>Nuevas 1</strong></div>
      {sampleThreads.map(({ id, name, initials, snippet, time, status, tone }) => (
        <div className="lp-preview-thread" data-thread={id} data-current={id === "ana"} key={id}>
          <span className="lp-preview-avatar" data-tone={tone}>{initials}</span>
          <span className="lp-preview-thread-name"><strong>{name}</strong><small>{snippet}</small><small>{status}</small></span>
          <small>{time}</small>
        </div>
      ))}
    </div>
  );
}

function WhatsAppChat() {
  return (
    <div className="lp-preview-inbox-chat">
      <div className="lp-preview-inbox-contact">
        <span className="lp-preview-avatar" data-tone="violet">AT</span>
        <div><strong>Ana Torres</strong><small><i />WhatsApp · En línea</small></div>
        <span className="lp-preview-chat-action"><EllipsisHorizontalIcon /></span>
      </div>
      <div className="lp-preview-messages">
        <span className="lp-preview-message-date">Hoy</span>
        {sampleMessages.map(({ own, text, time }) => (
          <div className="lp-preview-message" data-own={own} key={time}>
            <span>{text}</span><small>{time}</small>
          </div>
        ))}
      </div>
      <div className="lp-preview-message-compose">
        <span className="lp-preview-chat-action"><PlusIcon /></span>
        <span>Escribe una respuesta…</span>
        <span className="lp-preview-send"><PaperAirplaneIcon /></span>
      </div>
    </div>
  );
}

function WhatsAppContact() {
  return (
    <div className="lp-preview-contact-details">
      <div><span className="lp-preview-avatar" data-tone="violet">AT</span><strong>Ana Torres</strong><small>Cliente desde enero</small></div>
      <div>
        <small>DATOS DE CONTACTO</small>
        <small>Teléfono</small><strong>Ejemplo ficticio</strong>
        <small>Canal</small><strong className="lp-preview-contact-channel"><i />WhatsApp</strong>
      </div>
      <div>
        <small>CONECTADO CON NECTO</small>
        <span>Pedidos</span><span>Agendamiento</span>
      </div>
      <strong className="lp-preview-contact-label">Organizar seguimiento</strong>
    </div>
  );
}

export function WhatsAppPreview() {
  const scene = useEntrance<HTMLElement>(.25);

  return (
    <figure ref={scene} className="lp-preview lp-preview--whatsapp" role="img" aria-label="Centro de conversaciones y vista en un teléfono de WhatsApp con datos ficticios">
      <div className="lp-preview-scene" aria-hidden="true">
        <div className="lp-preview-inbox">
          <div className="lp-preview-inbox-bar">
            <DemoMark />
            <strong>Centro de conversaciones</strong>
            <span><i />Equipo disponible</span>
          </div>
          <div className="lp-preview-inbox-layout">
            <WhatsAppThreads />
            <WhatsAppChat />
            <WhatsAppContact />
          </div>
        </div>
        <div className="lp-preview-phone">
          <div className="lp-preview-phone-camera" />
          <div className="lp-preview-phone-heading">
            <ArrowLeftIcon />
            <span className="lp-preview-avatar" data-tone="coral">MO</span>
            <div><strong>Mi negocio</strong><small>en línea</small></div>
          </div>
          <div className="lp-preview-message" data-own="true" data-motion-target>
            <span>Hola, quisiera agendar una cita para esta semana.</span><small>10:45</small>
          </div>
          <div className="lp-preview-phone-compose">Mensaje <span className="lp-preview-send"><PaperAirplaneIcon /></span></div>
        </div>
        <div className="lp-preview-float lp-preview-whatsapp-notification">
          <span className="lp-preview-token" data-tone="mint"><ChatBubbleOvalLeftIcon /></span>
          <div><strong>Nuevo mensaje</strong><small>Mariana · hace un momento</small></div>
        </div>
        <div className="lp-preview-float lp-preview-whatsapp-saved">
          <span className="lp-preview-token" data-tone="coral"><CheckIcon /></span>
          <div><strong>Contacto organizado</strong><small>Listo para seguimiento</small></div>
        </div>
      </div>
    </figure>
  );
}
