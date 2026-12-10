import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { NectoFooter } from "@/brand/NectoFooter";
import { WorkspaceReturnLink } from "../components/WorkspaceReturnLink";
import { NectoLogo } from "@/brand/NectoLogo";
import { LEGAL_PATHS } from "@/modules/legal";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button";
import { PageMeta } from "@/shell/meta";
import { HelpHeroArt } from "../components/HelpHeroArt";
import {
  BookMonolineIcon,
  SearchMonolineIcon,
  WhatsAppMonolineIcon,
} from "../components/HelpIcons";
import { HelpBackdrop, HelpGuideArt } from "../components/HelpSceneArt";
import {
  HELP_GUIDES,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_EMAIL_SLA,
  SUPPORT_HOURS_LABEL,
  SUPPORT_WHATSAPP_SLA,
  SUPPORT_WHATSAPP_URL,
  getHelpCategoryBySlug,
  searchHelpCatalog,
  type HelpGuideTrack,
} from "../data/helpContent";
import { HELP_FAQS_PATH } from "../paths";
import "../styles/help.css";

const GUIDE_IDS = new Set<HelpGuideTrack["id"]>(HELP_GUIDES.map((g) => g.id));

export default function HelpPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const searchInputId = useId();
  const autocompleteId = useId();
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeGuideId, setActiveGuideId] = useState<HelpGuideTrack["id"]>("primeros-pasos");

  const activeGuide = useMemo(
    () => HELP_GUIDES.find((guide) => guide.id === activeGuideId) ?? HELP_GUIDES[0],
    [activeGuideId],
  );

  const trimmedQuery = query.trim();
  const liveResults = useMemo(
    () => (trimmedQuery.length > 0 ? searchHelpCatalog(trimmedQuery) : null),
    [trimmedQuery],
  );

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    const cleanHash = hash.slice(1);
    if (cleanHash.startsWith("guias-")) {
      const requestedGuideId = cleanHash.slice("guias-".length) as HelpGuideTrack["id"];
      if (GUIDE_IDS.has(requestedGuideId)) {
        setActiveGuideId(requestedGuideId);
      }
      document.getElementById("guias")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    document.getElementById(cleanHash)?.scrollIntoView({ behavior: "smooth" });
  }, [hash]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [dropdownOpen]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDropdownOpen(false);
    navigate(trimmedQuery ? `${HELP_FAQS_PATH}?q=${encodeURIComponent(trimmedQuery)}` : HELP_FAQS_PATH);
  };

  const scrollToSection = (section: "canales" | "guias") => {
    document.getElementById(section)?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSelectGuideFromSearch = (guideId: HelpGuideTrack["id"]) => {
    setActiveGuideId(guideId);
    setDropdownOpen(false);
    document.getElementById("guias")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % HELP_GUIDES.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + HELP_GUIDES.length) % HELP_GUIDES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = HELP_GUIDES.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextGuide = HELP_GUIDES[nextIndex];
    if (nextGuide) {
      setActiveGuideId(nextGuide.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const showAutocomplete = dropdownOpen && trimmedQuery.length > 0 && liveResults !== null;

  return (
    <div className="help-page" id="inicio">
      <PageMeta
        title="Centro de ayuda · Necto"
        description="Canales de soporte, guías paso a paso y artículos de ayuda por categoría para operar tu negocio en Necto."
      />

      <a className="help-skip" href="#contenido-ayuda">
        Saltar al contenido
      </a>

      <HelpBackdrop />

      {/* Full-Width Minimal Sticky Topbar */}
      <header className="help-topbar">
        <div className="help-topbar-inner">
          <div className="help-brand">
            <NectoLogo width={132} height={19} />
            <span>Centro de ayuda</span>
          </div>

          <nav className="help-nav" aria-label="Secciones de ayuda">
            <WorkspaceReturnLink />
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
        {/* 1. Calm Hero Band with Live Search Autocomplete + NECTO Vector Console */}
        <section className="help-hero" aria-labelledby="help-hero-title">
          <div className="help-container help-hero-grid">
            <div className="help-hero-copy">
              <p className="help-hero-kicker">¿Tienes preguntas?</p>
              <h1 id="help-hero-title">¿Cómo podemos ayudarte hoy?</h1>
              <p className="help-hero-lead">
                Encuentra respuestas claras sobre tu negocio, accesos y módulos, o conversa
                directamente con nuestro equipo.
              </p>

              <div className="help-search-wrap" ref={searchWrapRef}>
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
                    autoComplete="off"
                    aria-expanded={showAutocomplete}
                    aria-controls={showAutocomplete ? autocompleteId : undefined}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setDropdownOpen(true);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setDropdownOpen(false);
                      }
                    }}
                    placeholder="Busca un tema: negocio, OTP, pedidos, turnos…"
                  />
                  <button type="submit" className="help-search-submit">
                    Buscar
                  </button>
                </form>

                {showAutocomplete && (
                  <div
                    id={autocompleteId}
                    className="help-autocomplete"
                    role="region"
                    aria-label="Sugerencias de búsqueda"
                  >
                    {liveResults.totalCount === 0 ? (
                      <div className="help-autocomplete-empty">
                        <p>No encontramos coincidencias para «{trimmedQuery}».</p>
                        <div className="help-autocomplete-empty-links">
                          <Link to={HELP_FAQS_PATH} onClick={() => setDropdownOpen(false)}>
                            Explorar categorías
                          </Link>
                          <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                            Escribir por WhatsApp
                          </a>
                        </div>
                      </div>
                    ) : (
                      <>
                        {liveResults.articles.length > 0 && (
                          <div className="help-autocomplete-group">
                            <span className="help-autocomplete-label">Artículos</span>
                            <ul className="help-autocomplete-list">
                              {liveResults.articles.slice(0, 4).map((article) => {
                                const cat = getHelpCategoryBySlug(article.categorySlug);
                                return (
                                  <li key={article.id}>
                                    <Link
                                      to={`${HELP_FAQS_PATH}/${article.categorySlug}#${article.id}`}
                                      className="help-autocomplete-item"
                                      onClick={() => setDropdownOpen(false)}
                                    >
                                      <strong>{article.question}</strong>
                                      <span>
                                        {cat ? cat.title : article.group} · {article.readTime}
                                      </span>
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        {liveResults.guides.length > 0 && (
                          <div className="help-autocomplete-group">
                            <span className="help-autocomplete-label">Guías paso a paso</span>
                            <ul className="help-autocomplete-list">
                              {liveResults.guides.map((guide) => (
                                <li key={guide.id}>
                                  <button
                                    type="button"
                                    className="help-autocomplete-item"
                                    onClick={() => handleSelectGuideFromSearch(guide.id)}
                                  >
                                    <strong>{guide.title}</strong>
                                    <span>
                                      Guía rápida · {guide.duration} · {guide.steps.length} pasos
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="help-autocomplete-footer">
                          <Link
                            to={`${HELP_FAQS_PATH}?q=${encodeURIComponent(trimmedQuery)}`}
                            onClick={() => setDropdownOpen(false)}
                          >
                            Ver todos los resultados ({liveResults.totalCount}) →
                          </Link>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="help-quick-topics" aria-label="Temas frecuentes">
                <span>Temas frecuentes:</span>
                <Link to={`${HELP_FAQS_PATH}/negocios-y-espacios`}>Negocios</Link>
                <Link to={`${HELP_FAQS_PATH}/accesos-y-equipo`}>Accesos OTP</Link>
                <Link to={`${HELP_FAQS_PATH}/modulo-pedidos`}>Pedidos</Link>
                <Link to={`${HELP_FAQS_PATH}/modulo-turnos`}>Turnos</Link>
                <Link to={`${HELP_FAQS_PATH}/legal-y-privacidad`}>Legal</Link>
              </div>
            </div>

            <div className="help-hero-visual">
              <HelpHeroArt />
            </div>
          </div>
        </section>

        {/* 2. Two Serene Primary Support Channels with Real Hours & SLA */}
        <section id="canales" className="help-channels" aria-label="Canales de atención">
          <div className="help-container help-channels-grid">
            <article className="help-channel">
              <div className="help-channel-icon help-icon-cyan">
                <WhatsAppMonolineIcon />
              </div>
              <h2>Escríbenos por WhatsApp</h2>
              <p>
                Habla con alguien de nuestro equipo para resolver dudas rápidas sobre tu cuenta o
                tu negocio.
              </p>
              <dl className="help-channel-meta">
                <div>
                  <dt>Horario</dt>
                  <dd>{SUPPORT_HOURS_LABEL}</dd>
                </div>
                <div>
                  <dt>Respuesta</dt>
                  <dd>{SUPPORT_WHATSAPP_SLA}</dd>
                </div>
              </dl>
              <div className="help-channel-actions">
                <a
                  href={SUPPORT_WHATSAPP_URL}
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
                <BookMonolineIcon />
              </div>
              <h2>Preguntas frecuentes</h2>
              <p>
                Explora artículos detallados por categoría para resolver tus dudas al instante, o
                escríbenos por correo.
              </p>
              <dl className="help-channel-meta">
                <div>
                  <dt>Base de ayuda</dt>
                  <dd>Disponible 24/7 en cualquier dispositivo</dd>
                </div>
                <div>
                  <dt>Correo</dt>
                  <dd>{SUPPORT_EMAIL_SLA}</dd>
                </div>
              </dl>
              <div className="help-channel-actions">
                <Link to={HELP_FAQS_PATH} className="help-btn help-btn-outline">
                  Ver preguntas frecuentes
                </Link>
                <a href={SUPPORT_EMAIL_HREF} className="help-text-link">
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </article>
          </div>
        </section>

        {/* 3. Calm Step-by-Step Guides with Full WAI-ARIA Keyboard Navigation */}
        <section id="guias" className="help-guides" aria-labelledby="help-guides-title">
          <div className="help-container">
            <header className="help-guides-header">
              <h2 id="help-guides-title">Guías paso a paso</h2>
              <p>Elige un tema para ver cómo configurarlo en pocos minutos.</p>
            </header>

            <div className="help-guides-tracks" role="tablist" aria-label="Guías disponibles">
              {HELP_GUIDES.map((guide, index) => {
                const isActive = activeGuide.id === guide.id;
                return (
                  <button
                    key={guide.id}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`guide-tab-${guide.id}`}
                    tabIndex={isActive ? 0 : -1}
                    aria-selected={isActive}
                    aria-controls={`guide-panel-${guide.id}`}
                    className="help-track-tab"
                    data-active={isActive ? "true" : "false"}
                    onClick={() => setActiveGuideId(guide.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                  >
                    <span className="help-track-top">
                      <strong>{guide.title}</strong>
                      <span className="help-track-duration">{guide.duration}</span>
                    </span>
                    <span className="help-track-desc">{guide.summary}</span>
                  </button>
                );
              })}
            </div>

            <div
              id={`guide-panel-${activeGuide.id}`}
              className="help-guide-detail"
              role="tabpanel"
              aria-labelledby={`guide-tab-${activeGuide.id}`}
            >
              <div className="help-guide-body">
                <div className="help-guide-steps-col">
                  <h3>{activeGuide.title}</h3>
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
                  <div className="help-guide-footer">
                    <Link
                      to={`${HELP_FAQS_PATH}/${activeGuide.categorySlug}`}
                      className="help-guide-more-link"
                    >
                      {activeGuide.deepLinkLabel} →
                    </Link>
                  </div>
                </div>

                <div className="help-guide-visual">
                  <HelpGuideArt guideId={activeGuide.id} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <NectoFooter variant="full" />
    </div>
  );
}
