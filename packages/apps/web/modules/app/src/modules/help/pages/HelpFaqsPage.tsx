import { useEffect, useId, useMemo, useState } from "react";
import { Link, NavLink, useParams, useSearchParams } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { LEGAL_PATHS } from "@/modules/legal";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button";
import { PageMeta } from "@/shell/meta";
import { HelpCategoryArt, HelpKnowledgeArt } from "../components/HelpSceneArt";
import {
  HELP_CATEGORIES,
  HELP_SUPPORT_EMAIL,
  HELP_WHATSAPP_URL,
  getArticlesByCategory,
  getHelpCategoryBySlug,
  groupArticlesBySection,
  searchHelpArticles,
  type HelpCategoryIconName,
  type HelpFaqArticle,
} from "../data/helpContent";
import { HELP_FAQS_PATH, HELP_PATH } from "../paths";
import "../styles/help.css";

function CategoryMonolineIcon({ name }: { name: HelpCategoryIconName }) {
  switch (name) {
    case "account":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5.5 19.5c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5" />
        </svg>
      );
    case "business":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 20h16M6 20V7.5L12 4l6 3.5V20M9.5 11.5h1m3 0h1m-5 3.5h1m3 0h1" />
        </svg>
      );
    case "access":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="5" y="11" width="14" height="9" rx="2.5" />
          <path d="M8.5 11V8a3.5 3.5 0 1 1 7 0v3M12 14.5v2" />
        </svg>
      );
    case "orders":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4.5 8.5 12 4.5l7.5 4v7L12 19.5l-7.5-4v-7Z" />
          <path d="M4.5 8.5 12 12.5l7.5-4M12 12.5v7" />
        </svg>
      );
    case "queues":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 8v4l2.8 1.8" />
        </svg>
      );
    case "legal":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 4.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V6A1.5 1.5 0 0 1 7.5 4.5Z" />
          <path d="M14 4.5V9h4M9.5 13h5M9.5 16h3.5" />
        </svg>
      );
  }
}

function ArticleBookIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 6.5h6a2.5 2.5 0 0 1 2.5 2.5v10a2 2 0 0 0-2-2h-6.5V6.5Z" />
      <path d="M19.5 6.5h-6A2.5 2.5 0 0 0 11 9v10a2 2 0 0 1 2-2h6.5V6.5Z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="help-chevron"
      data-open={open ? "true" : "false"}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function ExpandableArticleCard({
  article,
  open,
  onToggle,
  categoryBadge,
}: {
  article: HelpFaqArticle;
  open: boolean;
  onToggle: () => void;
  categoryBadge?: string;
}) {
  return (
    <article className="hkb-article-card" data-open={open ? "true" : "false"}>
      <button
        type="button"
        className="hkb-article-trigger"
        aria-expanded={open}
        aria-controls={`hkb-answer-${article.id}`}
        onClick={onToggle}
      >
        <span className="hkb-article-icon" aria-hidden="true">
          <ArticleBookIcon />
        </span>
        <span className="hkb-article-head">
          {categoryBadge && <span className="hkb-article-badge">{categoryBadge}</span>}
          <span className="hkb-article-question">{article.question}</span>
          {!open && <span className="hkb-article-excerpt">{article.excerpt}</span>}
        </span>
        <ChevronIcon open={open} />
      </button>

      {open && (
        <div id={`hkb-answer-${article.id}`} className="hkb-article-body">
          <p>{article.answer}</p>
          {article.linkTo && (
            <Link to={article.linkTo.to} className="hkb-article-link">
              {article.linkTo.label} →
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

export default function HelpFaqsPage() {
  const { categorySlug } = useParams<{ categorySlug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputId = useId();

  const initialQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initialQuery);
  const [openArticleId, setOpenArticleId] = useState<string | null>(null);

  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    setOpenArticleId(null);
  }, [categorySlug]);

  const activeCategory = useMemo(() => getHelpCategoryBySlug(categorySlug), [categorySlug]);
  const trimmedQuery = query.trim();

  const searchResults = useMemo(
    () => (trimmedQuery ? searchHelpArticles(trimmedQuery) : []),
    [trimmedQuery],
  );

  const groupedCategoryArticles = useMemo(() => {
    if (!activeCategory) return [];
    return groupArticlesBySection(getArticlesByCategory(activeCategory.slug));
  }, [activeCategory]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim()) {
      setSearchParams({ q: value }, { replace: true });
    } else if (searchParams.has("q")) {
      setSearchParams({}, { replace: true });
    }
  };

  const pageTitle = activeCategory
    ? `${activeCategory.title} · Preguntas frecuentes · Necto`
    : "Preguntas frecuentes · Centro de ayuda Necto";

  return (
    <div className="help-page" id="inicio">
      <PageMeta
        title={pageTitle}
        description="Explora preguntas frecuentes y guías de Necto organizadas por categoría."
      />

      <a className="help-skip" href="#contenido-preguntas">
        Saltar al contenido
      </a>

      {/* Full-Width Minimal Sticky Topbar */}
      <header className="help-topbar">
        <div className="help-topbar-inner">
          <Link to={HELP_PATH} className="help-brand help-brand-link">
            <NectoLogo width={132} height={19} />
            <span>Centro de ayuda</span>
          </Link>

          <nav className="help-nav" aria-label="Navegación del centro de ayuda">
            <Link to={HELP_PATH}>Inicio</Link>
            <NavLink to={HELP_FAQS_PATH} end={!activeCategory} aria-current="page">
              Preguntas frecuentes
            </NavLink>
            <Link to={`${HELP_PATH}#guias`}>Guías</Link>
            <Link to={LEGAL_PATHS.terms}>Centro legal</Link>
          </nav>

          <div className="help-topbar-controls">
            <ThemeIconButton className="help-theme" />
          </div>
        </div>
      </header>

      {/* Calm Search Banner */}
      <section className="hkb-banner" data-compact={activeCategory ? "true" : "false"}>
        <div className={activeCategory ? "help-container hkb-banner-inner" : "help-container hkb-banner-grid"}>
          <div className={activeCategory ? "hkb-banner-compact-wrap" : "hkb-banner-copy"}>
            {!activeCategory && (
              <>
                <p className="help-hero-kicker">Preguntas frecuentes</p>
                <h1>¿Cómo podemos ayudarte?</h1>
                <p>Explora las categorías o busca cualquier duda sobre Necto.</p>
              </>
            )}

            <div className="help-search hkb-search" role="search">
              <label className="help-sr-only" htmlFor={searchInputId}>
                Buscar en preguntas frecuentes
              </label>
              <span className="help-search-icon" aria-hidden="true">
                <SearchIcon />
              </span>
              <input
                id={searchInputId}
                type="search"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                placeholder="Busca en nuestro centro de ayuda…"
              />
              {trimmedQuery && (
                <button
                  type="button"
                  className="help-search-clear"
                  onClick={() => handleQueryChange("")}
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {!activeCategory && (
            <div className="hkb-banner-visual">
              <HelpKnowledgeArt />
            </div>
          )}
        </div>
      </section>

      {/* Context Bar (Category Detail View) */}
      {activeCategory && !trimmedQuery && (
        <div className="hkb-context-bar">
          <div className="help-container hkb-context-inner">
            <Link to={HELP_FAQS_PATH} className="hkb-back-link">
              ← Volver a categorías
            </Link>
            <div className="hkb-context-meta">
              <span className="hkb-context-pill">{activeCategory.title}</span>
              <p>{activeCategory.description}</p>
            </div>
          </div>
        </div>
      )}

      <main id="contenido-preguntas" className="hkb-main">
        <div className="help-container">
          {/* Mode 1: Instant Search Results */}
          {trimmedQuery ? (
            <section className="hkb-results" aria-label="Resultados de búsqueda">
              <div className="hkb-results-head">
                <h2>
                  {searchResults.length === 1
                    ? "1 resultado encontrado"
                    : `${searchResults.length} resultados encontrados`}
                </h2>
                <button
                  type="button"
                  className="help-text-link"
                  onClick={() => handleQueryChange("")}
                >
                  Ver todas las categorías
                </button>
              </div>

              {searchResults.length > 0 ? (
                <div className="hkb-article-stack">
                  {searchResults.map((article) => {
                    const cat = getHelpCategoryBySlug(article.categorySlug);
                    return (
                      <ExpandableArticleCard
                        key={article.id}
                        article={article}
                        open={openArticleId === article.id}
                        categoryBadge={cat ? `${cat.title} · ${article.group}` : article.group}
                        onToggle={() =>
                          setOpenArticleId((prev) => (prev === article.id ? null : article.id))
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="help-faq-empty">
                  <p>
                    No encontramos artículos para «{trimmedQuery}». Puedes escribirnos por{" "}
                    <a href={HELP_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                      WhatsApp
                    </a>{" "}
                    o a <a href={`mailto:${HELP_SUPPORT_EMAIL}`}>{HELP_SUPPORT_EMAIL}</a>.
                  </p>
                  <button
                    type="button"
                    className="help-btn help-btn-outline-sm"
                    onClick={() => handleQueryChange("")}
                  >
                    Limpiar búsqueda
                  </button>
                </div>
              )}
            </section>
          ) : activeCategory ? (
            /* Mode 2: Selected Category with Sticky Sidebar + Grouped Articles */
            <div className="hkb-detail-layout">
              <aside className="hkb-sidebar" aria-label="Categorías de ayuda">
                <h2>Categorías</h2>
                <nav className="hkb-sidebar-nav">
                  {HELP_CATEGORIES.map((category) => (
                    <NavLink
                      key={category.slug}
                      to={`${HELP_FAQS_PATH}/${category.slug}`}
                      className="hkb-sidebar-link"
                    >
                      {category.title}
                    </NavLink>
                  ))}
                </nav>
              </aside>

              <div className="hkb-detail-content">
                <header className="hkb-category-hero">
                  <div className="hkb-category-hero-copy">
                    <span className="hkb-context-pill">Categoría</span>
                    <h1>{activeCategory.title}</h1>
                    <p>{activeCategory.description}</p>
                  </div>
                  <div className="hkb-category-hero-visual">
                    <HelpCategoryArt slug={activeCategory.slug} />
                  </div>
                </header>

                {groupedCategoryArticles.map(({ group, items }) => (
                  <section key={group} className="hkb-group">
                    <h2 className="hkb-group-title">{group}</h2>
                    <div className="hkb-article-stack">
                      {items.map((article) => (
                        <ExpandableArticleCard
                          key={article.id}
                          article={article}
                          open={openArticleId === article.id}
                          onToggle={() =>
                            setOpenArticleId((prev) => (prev === article.id ? null : article.id))
                          }
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          ) : (
            /* Mode 3: All Categories Directory (2-column serene grid) */
            <section className="hkb-directory" aria-labelledby="hkb-dir-title">
              <div className="hkb-directory-head">
                <h2 id="hkb-dir-title">Ver todas las categorías</h2>
                <Link to={HELP_PATH} className="help-text-link">
                  ← Volver al inicio de ayuda
                </Link>
              </div>

              <div className="hkb-category-grid">
                {HELP_CATEGORIES.map((category) => {
                  const count = getArticlesByCategory(category.slug).length;
                  return (
                    <Link
                      key={category.slug}
                      to={`${HELP_FAQS_PATH}/${category.slug}`}
                      className="hkb-category-card"
                    >
                      <span
                        className={`hkb-category-icon ${category.tint === "cyan" ? "help-icon-cyan" : "help-icon-cream"}`}
                        aria-hidden="true"
                      >
                        <CategoryMonolineIcon name={category.icon} />
                      </span>
                      <span className="hkb-category-copy">
                        <span className="hkb-category-title-row">
                          <strong>{category.title}</strong>
                          <span className="hkb-category-count">
                            {count} {count === 1 ? "artículo" : "artículos"}
                          </span>
                        </span>
                        <span className="hkb-category-desc">{category.description}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="help-footer">
        <div className="help-container help-footer-inner">
          <span>© 2026 Necto · Centro de ayuda</span>
          <div className="help-footer-links">
            <Link to={HELP_PATH}>Inicio de ayuda</Link>
            <Link to={LEGAL_PATHS.terms}>Términos</Link>
            <Link to={LEGAL_PATHS.privacy}>Privacidad</Link>
            <Link to={LEGAL_PATHS.cookies}>Cookies</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
