import { useRef, useState, type KeyboardEvent } from "react";
import { ArrowRightIcon, ChatBubbleLeftEllipsisIcon, CircleStackIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { getTabIndex } from "./landingData";
import { ProductPreview, WhatsAppPreview } from "./ProductPreview";
import { dashboardView, demoModules, landingModules, type LandingViewId } from "./previewData";
import { useSelectionMotion } from "./useLandingMotion";

export function OverviewSection() {
  return (
    <section className="landing-section landing-overview" id="necto" aria-labelledby="landing-overview-title" tabIndex={-1}>
      <div className="landing-container landing-overview-grid">
        <div className="landing-overview-art"><ProductPreview variant="overview" /></div>
        <div className="landing-section-copy">
          <p className="landing-eyebrow">Conoce Necto</p>
          <h2 className="landing-title" id="landing-overview-title">Tu negocio, más simple <br className="landing-desktop-break" />y <em>conectado</em></h2>
          <p>Necto reúne en un mismo lugar las herramientas que necesitas para organizar tu operación, conectar con tus clientes y tomar mejores decisiones.</p>
          <ul className="landing-overview-benefits">
            <li><span><CircleStackIcon aria-hidden="true" /></span><div><strong>Una sola plataforma</strong><p>Toda la operación, sin saltar entre herramientas.</p></div></li>
            <li><span><SparklesIcon aria-hidden="true" /></span><div><strong>Hecha para crecer</strong><p>Módulos flexibles que se adaptan a tu ritmo.</p></div></li>
          </ul>
          <a className="landing-text-link" href="#modulos">Explora las posibilidades <ArrowRightIcon aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  );
}

// Normalize the visible part to 100 units. The rest continues behind the frame.
const connections = {
  referrals: { path: "M218 50c80 0 125 4 160 61", color: "#ff6b22", length: 250 },
  appointments: { path: "M162 229H345", color: "#6658e8", length: 145 },
  orders: { path: "M230 419c72 0 126-24 171-65", color: "#f34d7b", length: 155 },
  scheduling: { path: "M1038 50c-80 0-125 4-160 61", color: "#36bfe7", length: 250 },
  queues: { path: "M1094 229H911", color: "#1452c4", length: 145 },
  inventory: { path: "M1026 419c-72 0-126-24-171-65", color: "#21a980", length: 155 },
};
const connectionPaths = Object.values(connections).map(({ path }) => path).join(" ");

export function EcosystemSection() {
  const [view, setView] = useState<LandingViewId>("dashboard");
  const pulse = useSelectionMotion<SVGPathElement>(view);
  const connection = view === "dashboard" ? null : connections[view];
  const viewLabel = view === "dashboard" ? "Vista general" : demoModules[view].heading;

  return (
    <section className="landing-section landing-ecosystem" id="modulos" aria-labelledby="landing-ecosystem-title" tabIndex={-1}>
      <div className="landing-container">
        <div className="landing-feature-header landing-ecosystem-heading">
          <div className="landing-section-copy">
            <p className="landing-eyebrow">Explora el ecosistema</p>
            <h2 className="landing-title" id="landing-ecosystem-title">Una plataforma.<br />Todo conectado.</h2>
          </div>
          <p>Seis módulos, un mismo lugar. Selecciona una herramienta para explorar su interfaz.</p>
        </div>
        <div className="landing-ecosystem-grid" role="group" aria-label="Explorar módulos">
          <svg className="landing-ecosystem-links" viewBox="0 0 1256 470" preserveAspectRatio="none" aria-hidden="true">
            <path d={connectionPaths} />
            {connection && (
              <path key={view} ref={pulse} className="landing-ecosystem-pulse" d={connection.path} stroke={connection.color} pathLength={connection.length} />
            )}
          </svg>
          {landingModules.map(({ id, label, artwork }, index) => (
            <button
              type="button"
              key={id}
              className="landing-ecosystem-option"
              data-slot={index + 1}
              data-module={id}
              aria-pressed={view === id}
              aria-controls="landing-ecosystem-preview"
              onPointerEnter={event => { if (event.pointerType === "mouse") setView(id); }}
              onFocus={() => setView(id)}
              onClick={() => setView(id)}
            >
              <span className="landing-module-icon"><img loading="lazy" src={artwork} width="22" height="22" alt="" /></span>
              {label}
            </button>
          ))}
          <div className="landing-ecosystem-art" id="landing-ecosystem-preview" role="region" aria-label={`Vista de ${viewLabel}`}>
            <ProductPreview view={view} variant="ecosystem" />
            <div className="landing-ecosystem-status" aria-hidden="true">
              <ChatBubbleLeftEllipsisIcon /><span><strong>Atención automática</strong><small>Vista de ejemplo</small></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function WhatsAppSection() {
  return (
    <section className="landing-section landing-whatsapp" aria-labelledby="landing-whatsapp-title">
      <div className="landing-container">
        <div className="landing-feature-header landing-whatsapp-heading">
          <div className="landing-section-copy">
            <p className="landing-eyebrow">WhatsApp en Necto</p>
            <h2 className="landing-title" id="landing-whatsapp-title">Tu negocio y tus conversaciones, <em>conectados en un solo <br className="landing-desktop-break" />lugar</em></h2>
            <p>Explora con datos ficticios cómo se verían las conversaciones y el seguimiento de cada cliente en un mismo espacio.</p>
          </div>
          <div className="landing-whatsapp-note">
            <span><ChatBubbleLeftEllipsisIcon aria-hidden="true" /></span>
            <div><strong>Atención conectada a tu operación</strong><p>Cada conversación se puede consultar junto a la información y los procesos relacionados.</p></div>
          </div>
        </div>
        <div className="landing-whatsapp-art"><WhatsAppPreview /></div>
      </div>
    </section>
  );
}

const [referrals, appointments, orders, scheduling, queues, inventory] = landingModules;
const platformViews = [dashboardView, referrals, scheduling, appointments, queues, orders, inventory];

export function PlatformSection() {
  const [view, setView] = useState<LandingViewId>("dashboard");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = getTabIndex(event.key, index, platformViews.length);
    if (next === undefined) return;
    event.preventDefault();
    tabRefs.current[next]?.focus();
  }

  return (
    <section className="landing-section landing-platform" id="plataforma" aria-labelledby="landing-platform-title" tabIndex={-1}>
      <div className="landing-container">
        <div className="landing-feature-header landing-platform-heading">
          <div className="landing-section-copy">
            <p className="landing-eyebrow">La plataforma en acción</p>
            <h2 className="landing-title" id="landing-platform-title">Del primer contacto<br /> a la siguiente <em>decisión.</em></h2>
            <p>Explora las vistas de la plataforma. Información clara, flujos simples y una operación conectada.</p>
          </div>
          <div className="landing-platform-note"><strong>Vista ilustrativa · Datos de ejemplo</strong><p>Selecciona una herramienta para cambiar la interfaz principal.</p></div>
        </div>
        <div className="landing-platform-tabs" role="tablist" aria-label="Vistas de la plataforma">
          {platformViews.map(({ id, label, artwork }, index) => (
            <button
              key={id}
              ref={node => { tabRefs.current[index] = node; }}
              type="button"
              role="tab"
              id={`landing-tab-${id}`}
              aria-selected={view === id}
              aria-controls="landing-platform-preview"
              tabIndex={view === id ? 0 : -1}
              onFocus={() => setView(id)}
              onClick={() => setView(id)}
              onKeyDown={event => onTabKeyDown(event, index)}
            >
              <img loading="lazy" src={artwork} width="16" height="16" alt="" />{label}
            </button>
          ))}
        </div>
        <div className="landing-platform-art" role="tabpanel" id="landing-platform-preview" aria-labelledby={`landing-tab-${view}`} tabIndex={0}>
          <ProductPreview view={view} variant="platform" />
        </div>
      </div>
    </section>
  );
}
