import { useRef, useState, type KeyboardEvent } from "react";
import { getTabIndex } from "./landingData";
import { ProductPreview } from "./ProductPreview";
import { dashboardView, landingModules, type LandingViewId } from "./previewData";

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
            <h2 className="landing-title" id="landing-platform-title">Explora <em>la plataforma.</em></h2>
            <p>Cambia de vista para ver las tareas y los datos que consulta tu equipo.</p>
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
