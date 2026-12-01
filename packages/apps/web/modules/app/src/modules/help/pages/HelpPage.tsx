import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { LEGAL_PATHS } from "@/modules/legal";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button";
import { PageMeta } from "@/shell/meta";
import { HelpHeroArt } from "../components/HelpHeroArt";
import { HelpGuideArt } from "../components/HelpSceneArt";
import {
  HELP_GUIDES,
  HELP_SUPPORT_EMAIL,
  HELP_WHATSAPP_URL,
  type HelpGuideTrack,
} from "../data/helpContent";
import { HELP_FAQS_PATH } from "../paths";
import "../styles/help.css";

function WhatsAppMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.5 11.7a8.5 8.5 0 0 1-12.5 7.5L4 20.5l1.3-3.9a8.5 8.5 0 1 1 15.2-4.9Z" />
      <path d="M9.6 9.2c.2-.4.5-.5.8-.4l1 .4c.3.1.4.4.3.7l-.4.9c.6 1 1.4 1.8 2.4 2.4l.9-.4c.3-.1.6 0 .7.3l.4 1c.1.3 0 .6-.4.8-.9.5-2.1.4-3.4-.3a9.2 9.2 0 0 1-3-3c-.7-1.3-.8-2.5-.3-3.4Z" />
    </svg>
  );
}

function GuideSparkMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 6.5h6a2.5 2.5 0 0 1 2.5 2.5v10a2 2 0 0 0-2-2h-6.5V6.5Z" />
      <path d="M19.5 6.5h-6A2.5 2.5 0 0 0 11 9v10a2 2 0 0 1 2-2h6.5V6.5Z" />
    </svg>
  );
}

function SearchMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

export default function HelpPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const searchInputId = useId();
  const guidesSectionRef = useRef<HTMLElement>(null);

  const [query, setQuery] = useState("");
  const [activeGuideId, setActiveGuideId] = useState<HelpGuideTrack["id"] | null>("primeros-pasos");

  const activeGuide = useMemo(
    () => HELP_GUIDES.find((guide) => guide.id === activeGuideId) ?? null,
    [activeGuideId],
  );

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    const targetId = hash.slice(1);
    const target = document.getElementById(targetId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
      if (targetId === "guias" && !activeGuideId) {
        setActiveGuideId("primeros-pasos");
      }
    }
  }, [hash]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = query.trim();
    navigate(clean ? `${HELP_FAQS_PATH}?q=${encodeURIComponent(clean)}` : HELP_FAQS_PATH);
  };

  const scrollToSection = (section: "canales" | "guias") => {
    const el = document.getElementById(section);
    el?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSelectGuide = (guideId: HelpGuideTrack["id"]) => {
    setActiveGuideId((prev) => (prev === guideId ? null : guideId));
  };

  return (
    <div className="help-page" id="inicio">
      <PageMeta
        title="Centro de ayuda · Necto"
        description="Canales de soporte, guías paso a paso y preguntas frecuentes por categoría para operar tu negocio en Necto."
      />

      <a className="help-skip" href="#contenido-ayuda">
        Saltar al contenido
      </a>

      {/* Full-Width Minimal Sticky Topbar */}
      <header className="help-topbar">
        <div className="help-topbar-inner">
          <div className="help-brand">
            <NectoLogo width={132} height={19} />
            <span>Centro de ayuda</span>
          </div>

          <nav className="help-nav" aria-label="Secciones de ayuda">
            <button type="button" onClick={() => scrollToSection("canales")}>
              Canales
            </button>
            <button type="button" onClick={() => scrollToSection("guias")}>
              Guías
            </button>
            <Link to={HELP_FAQS_PATH}>Preguntas frecuentes</Link>
            <Link to={LEGAL_PATHS.terms}>Centro legal</Link>
          </nav>

          <div className="help-topbar-controls">
            <ThemeIconButton className="help-theme" />
          </div>
        </div>
      </header>

      <main id="contenido-ayuda">
        {/* 1. Calm Hero Band with Original NECTO Flat Editorial Vector Art */}
        <section className="help-hero" aria-labelledby="help-hero-title">
          <div className="help-container help-hero-grid">
            <div className="help-hero-copy">
              <p className="help-hero-kicker">¿Tienes preguntas?</p>
              <h1 id="help-hero-title">Estamos aquí para ayudarte con Necto</h1>
              <p className="help-hero-lead">
                Encuentra respuestas claras organizadas por tema, recorre nuestras guías o conversa
                directamente con nuestro equipo.
              </p>

              <form className="help-search" role="search" onSubmit={handleSearchSubmit}>
                <label className="help-sr-only" htmlFor={searchInputId}>
                  Buscar en el centro de ayuda
                </label>
                <span className="help-search-icon" aria-hidden="true">
                  <SearchMonolineIcon />
                </span>
                <input
                  id={searchInputId}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Busca por tema: negocio, OTP, pedidos, turnos…"
                />
                <button type="submit" className="help-search-submit">
                  Buscar
                </button>
              </form>
            </div>

            <div className="help-hero-visual">
              <HelpHeroArt />
            </div>
          </div>
        </section>

        {/* 2. Two Serene Primary Support Channels */}
        <section id="canales" className="help-channels" aria-label="Canales de atención">
          <div className="help-container help-channels-grid">
            <article className="help-channel">
              <div className="help-channel-icon help-icon-cyan">
                <WhatsAppMonolineIcon />
              </div>
              <h2>Escríbenos por WhatsApp</h2>
              <p>
                Comunícate con alguien de nuestro equipo para resolver dudas rápidas sobre tu
                cuenta o la operación de tu negocio.
              </p>
              <div className="help-channel-actions">
                <a
                  href={HELP_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="help-btn help-btn-primary"
                >
                  Escribir por WhatsApp
                </a>
              </div>
            </article>

            <article className="help-channel">
              <div className="help-channel-icon help-icon-cream">
                <GuideSparkMonolineIcon />
              </div>
              <h2>Central de preguntas frecuentes</h2>
              <p>
                Explora artículos y soluciones organizados por categoría para resolver tus dudas al
                instante, o escríbenos por correo.
              </p>
              <div className="help-channel-actions">
                <Link to={HELP_FAQS_PATH} className="help-btn help-btn-outline">
                  Ir a preguntas frecuentes
                </Link>
                <a href={`mailto:${HELP_SUPPORT_EMAIL}`} className="help-text-link">
                  {HELP_SUPPORT_EMAIL}
                </a>
              </div>
            </article>
          </div>
        </section>

        {/* 3. Practical Step-by-Step Guides Prepared for NECTO Modules */}
        <section id="guias" ref={guidesSectionRef} className="help-guides" aria-labelledby="help-guides-title">
          <div className="help-container">
            <div className="help-guides-head">
              <div className="help-guides-copy">
                <p className="help-section-kicker">Explora</p>
                <h2 id="help-guides-title">Guías preparadas para tu negocio</h2>
                <p>
                  Recorridos breves paso a paso para poner en marcha tu workspace, Pedidos y Turnos
                  sin complicaciones.
                </p>
              </div>

              <div className="help-guides-tracks" role="list">
                {HELP_GUIDES.map((guide) => {
                  const isActive = activeGuideId === guide.id;
                  return (
                    <div key={guide.id} className="help-track-card" data-active={isActive ? "true" : "false"} role="listitem">
                      <span className="help-track-meta">
                        {guide.badge} · {guide.duration}
                      </span>
                      <h3>{guide.title}</h3>
                      <p>{guide.summary}</p>
                      <button
                        type="button"
                        className={isActive ? "help-btn help-btn-indigo" : "help-btn help-btn-outline-sm"}
                        aria-expanded={isActive}
                        aria-controls={`guide-panel-${guide.id}`}
                        onClick={() => handleSelectGuide(guide.id)}
                      >
                        {isActive ? "Ocultar guía" : "Ver guía"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeGuide && (
              <div
                id={`guide-panel-${activeGuide.id}`}
                className="help-guide-detail"
                role="region"
                aria-label={`Pasos de ${activeGuide.title}`}
              >
                <div className="help-guide-detail-head">
                  <div>
                    <span className="help-track-meta">
                      {activeGuide.badge} · Lectura de {activeGuide.duration}
                    </span>
                    <h3>{activeGuide.title}</h3>
                  </div>
                  <button
                    type="button"
                    className="help-text-link"
                    onClick={() => setActiveGuideId(null)}
                  >
                    Cerrar
                  </button>
                </div>

                <div className="help-guide-body">
                  <ol className="help-guide-steps">
                    {activeGuide.steps.map((step, index) => (
                      <li key={step.title}>
                        <span className="help-step-num" aria-hidden="true">
                          {index + 1}
                        </span>
                        <div>
                          <h4>{step.title}</h4>
                          <p>{step.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className="help-guide-visual">
                    <HelpGuideArt guideId={activeGuide.id} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Quiet Footer with Cross-Links to FAQs and Legal Center */}
      <footer className="help-footer">
        <div className="help-container help-footer-inner">
          <span>© 2026 Necto · Centro de ayuda</span>
          <div className="help-footer-links">
            <Link to={HELP_FAQS_PATH}>Preguntas frecuentes</Link>
            <Link to={LEGAL_PATHS.terms}>Términos</Link>
            <Link to={LEGAL_PATHS.privacy}>Privacidad</Link>
            <Link to={LEGAL_PATHS.cookies}>Cookies</Link>
            <a href="#inicio">Volver arriba ↑</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
