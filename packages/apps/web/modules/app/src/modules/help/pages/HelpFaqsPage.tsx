import { useEffect, useId, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useParams, useSearchParams } from "react-router";
import { NectoFooter } from "@/brand/NectoFooter";
import { WorkspaceReturnLink } from "../components/WorkspaceReturnLink";
import { NectoLogo } from "@/brand/NectoLogo";
import { LEGAL_PATHS } from "@/modules/legal";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button";
import { PageMeta } from "@/shell/meta";
import {
  BookMonolineIcon,
  CategoryMonolineIcon,
  CheckMonolineIcon,
  ChevronMonolineIcon,
  LinkCopyMonolineIcon,
  SearchMonolineIcon,
} from "../components/HelpIcons";
import { HelpBackdrop, HelpCategoryArt, HelpKnowledgeArt } from "../components/HelpSceneArt";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { ArticleTutorial } from "../components/ArticleTutorial";
import {
  HELP_CATEGORIES,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_WHATSAPP_URL,
  getArticlesByCategory,
  getHelpArticleById,
  getHelpCategoryBySlug,
  getRelatedArticles,
  groupArticlesBySection,
  searchHelpCatalog,
  type HelpFaqArticle,
} from "../data/helpContent";
import { HELP_FAQS_PATH, HELP_PATH } from "../paths";
import "../styles/help.css";

type ArticleFeedback = "yes" | "no";

function buildArticleShareUrl(article: HelpFaqArticle): string {
  const basePath = `${import.meta.env.BASE_URL.replace(/\/$/, "")}${HELP_FAQS_PATH}/${article.categorySlug}#${article.id}`;
  return `${window.location.origin}${basePath}`;
}

function ExpandableArticleCard({
  article,
  open,
  onToggle,
  categoryBadge,
  feedback,
  onFeedback,
}: {
  article: HelpFaqArticle;
  open: boolean;
  onToggle: () => void;
  categoryBadge?: string;
  feedback?: ArticleFeedback;
  onFeedback: (vote: ArticleFeedback) => void;
}) {
  const [copied, setCopied] = useState(false);

  const relatedArticles = useMemo(
    () => (open ? getRelatedArticles(article) : []),
    [open, article],
  );

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopyLink = async () => {
    const shareUrl = buildArticleShareUrl(article);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement("input");
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article
      id={`article-${article.id}`}
      className="hkb-article-card"
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        className="hkb-article-trigger"
        aria-expanded={open}
        aria-controls={`hkb-answer-${article.id}`}
        onClick={onToggle}
      >
        <span className="hkb-article-icon" aria-hidden="true">
          <BookMonolineIcon />
        </span>
        <span className="hkb-article-head">
          {categoryBadge && <span className="hkb-article-badge">{categoryBadge}</span>}
          <span className="hkb-article-question">{article.question}</span>
          {!open && <span className="hkb-article-excerpt">{article.excerpt}</span>}
        </span>
        <ChevronMonolineIcon open={open} />
      </button>

      {open && (
        <div id={`hkb-answer-${article.id}`} className="hkb-article-body">
          <div className="hkb-article-meta-bar">
            <span className="hkb-article-readtime">Lectura de {article.readTime}</span>
            <button type="button" className="hkb-copy-btn" onClick={handleCopyLink}>
              {copied ? <CheckMonolineIcon /> : <LinkCopyMonolineIcon />}
              <span>{copied ? "Enlace copiado" : "Copiar enlace"}</span>
            </button>
          </div>

          <MarkdownRenderer blocks={article.blocks} />

          <ArticleTutorial articleId={article.id} />

          <div className="hkb-feedback-bar" role="region" aria-label="Valoración del artículo">
            {!feedback ? (
              <>
                <span className="hkb-feedback-prompt">¿Te sirvió este artículo?</span>
                <div className="hkb-feedback-actions">
                  <button
                    type="button"
                    className="hkb-feedback-btn"
                    onClick={() => onFeedback("yes")}
                  >
                    Sí
                  </button>
                  <button
                    type="button"
                    className="hkb-feedback-btn"
                    onClick={() => onFeedback("no")}
                  >
                    No
                  </button>
                </div>
              </>
            ) : feedback === "yes" ? (
              <p className="hkb-feedback-thanks">
                Gracias por tu respuesta. Nos alegra que te haya servido.
              </p>
            ) : (
              <p className="hkb-feedback-thanks">
                Lamentamos no haber resuelto tu duda. Escríbenos por{" "}
                <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>{" "}
                o a <a href={SUPPORT_EMAIL_HREF}>{SUPPORT_EMAIL}</a> para ayudarte directamente.
              </p>
            )}
          </div>

          {relatedArticles.length > 0 && (
            <aside className="hkb-related-box" aria-label="Artículos relacionados">
              <span className="hkb-related-title">Artículos relacionados</span>
              <ul className="hkb-related-list">
                {relatedArticles.map((related) => (
                  <li key={related.id}>
                    <Link to={`${HELP_FAQS_PATH}/${related.categorySlug}#${related.id}`}>
                      <span>{related.question}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      )}
    </article>
  );
}

export default function HelpFaqsPage() {
  const { categorySlug } = useParams<{ categorySlug?: string }>();
  const { hash, pathname, search } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputId = useId();

  const initialQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initialQuery);
  const [openArticleId, setOpenArticleId] = useState<string | null>(null);
  const [feedbackByArticle, setFeedbackByArticle] = useState<Record<string, ArticleFeedback>>({});

  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  // Deep-linking: open and scroll smoothly to #article-id when present in the URL hash
  useEffect(() => {
    const hashId = hash.replace(/^#/, "");
    if (hashId && getHelpArticleById(hashId)) {
      setOpenArticleId(hashId);
      const frame = window.requestAnimationFrame(() => {
        document.getElementById(`article-${hashId}`)?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    window.scrollTo({ top: 0, behavior: "instant" });
    setOpenArticleId(null);
  }, [categorySlug, hash]);

  const activeCategory = useMemo(() => getHelpCategoryBySlug(categorySlug), [categorySlug]);
  const isInvalidCategory = Boolean(categorySlug && !activeCategory);
  const trimmedQuery = query.trim();

  const searchResults = useMemo(
    () => (trimmedQuery ? searchHelpCatalog(trimmedQuery) : null),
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

  const handleToggleArticle = (articleId: string) => {
    const nextId = openArticleId === articleId ? null : articleId;
    setOpenArticleId(nextId);

    const baseUrl = `${pathname}${search}`;
    window.history.replaceState(window.history.state, "", nextId ? `${baseUrl}#${nextId}` : baseUrl);
  };

  const handleArticleFeedback = (articleId: string, vote: ArticleFeedback) => {
    setFeedbackByArticle((prev) => ({ ...prev, [articleId]: vote }));
  };

  const pageTitle = activeCategory
    ? `${activeCategory.title} · Preguntas frecuentes · Necto`
    : "Preguntas frecuentes · Centro de ayuda Necto";

  return (
    <div className="help-page" id="inicio">
      <PageMeta
        title={pageTitle}
        description="Explora artículos y preguntas frecuentes de Necto organizadas por categoría."
      />

      <a className="help-skip" href="#contenido-preguntas">
        Saltar al contenido
      </a>

      <HelpBackdrop />

      {/* Full-Width Minimal Sticky Topbar */}
      <header className="help-topbar">
        <div className="help-topbar-inner">
          <Link to={HELP_PATH} className="help-brand help-brand-link">
            <NectoLogo width={132} height={19} />
            <span>Centro de ayuda</span>
          </Link>

          <nav className="help-nav" aria-label="Navegación del centro de ayuda">
            <WorkspaceReturnLink />
            <Link to={HELP_PATH}>Inicio de Ayuda</Link>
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
                <h1>¿Qué tema quieres consultar?</h1>
                <p>Busca con tus palabras o elige una categoría para encontrar la respuesta.</p>
              </>
            )}

            <div className="help-search hkb-search" role="search">
              <label className="help-sr-only" htmlFor={searchInputId}>
                Buscar en preguntas frecuentes
              </label>
              <span className="help-search-icon" aria-hidden="true">
                <SearchMonolineIcon />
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

      <main id="contenido-preguntas" className="hkb-main">
        <div className="help-container">
          {/* Mode 1: Unified Instant Search Results (Markdown Articles + Guides) */}
          {trimmedQuery && searchResults ? (
            <section className="hkb-results" aria-label="Resultados de búsqueda">
              <div className="hkb-results-head">
                <h2>
                  {searchResults.totalCount === 1
                    ? "1 resultado encontrado"
                    : `${searchResults.totalCount} resultados encontrados`}
                </h2>
                <button
                  type="button"
                  className="help-text-link"
                  onClick={() => handleQueryChange("")}
                >
                  Ver todas las categorías
                </button>
              </div>

              {searchResults.totalCount > 0 ? (
                <div className="hkb-results-groups">
                  {searchResults.articles.length > 0 && (
                    <div className="hkb-article-stack">
                      {searchResults.articles.map((article) => {
                        const cat = getHelpCategoryBySlug(article.categorySlug);
                        return (
                          <ExpandableArticleCard
                            key={article.id}
                            article={article}
                            open={openArticleId === article.id}
                            categoryBadge={cat ? `${cat.title} · ${article.group}` : article.group}
                            feedback={feedbackByArticle[article.id]}
                            onToggle={() => handleToggleArticle(article.id)}
                            onFeedback={(vote) => handleArticleFeedback(article.id, vote)}
                          />
                        );
                      })}
                    </div>
                  )}

                  {searchResults.guides.length > 0 && (
                    <div className="hkb-search-guides">
                      <h3 className="hkb-group-title">Guías paso a paso relacionadas</h3>
                      <div className="hkb-search-guides-grid">
                        {searchResults.guides.map((guide) => (
                          <Link
                            key={guide.id}
                            to={`${HELP_PATH}#guias-${guide.id}`}
                            className="hkb-guide-result-card"
                          >
                            <span className="hkb-guide-result-top">
                              <strong>{guide.title}</strong>
                              <span>{guide.duration}</span>
                            </span>
                            <span className="hkb-guide-result-desc">{guide.summary}</span>
                            <span className="hkb-guide-result-cta">Abrir guía paso a paso →</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="help-faq-empty">
                  <p>
                    No encontramos artículos para «{trimmedQuery}». Puedes escribirnos por{" "}
                    <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                      WhatsApp
                    </a>{" "}
                    o a <a href={SUPPORT_EMAIL_HREF}>{SUPPORT_EMAIL}</a>.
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
            /* Mode 2: Selected Category with Sticky Sidebar + Single Serene Header + Markdown Articles */
            <>
              <div className="hkb-breadcrumb-row">
                <Link to={HELP_FAQS_PATH} className="hkb-back-link">
                  ← Ver todas las categorías
                </Link>
              </div>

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
                            feedback={feedbackByArticle[article.id]}
                            onToggle={() => handleToggleArticle(article.id)}
                            onFeedback={(vote) => handleArticleFeedback(article.id, vote)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            </>
          ) : (
            /* Mode 3: All Categories Directory (+ Clean Notice when URL slug is unknown) */
            <section className="hkb-directory" aria-labelledby="hkb-dir-title">
              {isInvalidCategory && (
                <div className="hkb-invalid-notice" role="status">
                  <div>
                    <strong>No encontramos la categoría «{categorySlug}»</strong>
                    <p>
                      Puede que el enlace haya cambiado o esté mal escrito. Elige una de las
                      categorías disponibles abajo o busca directamente arriba.
                    </p>
                  </div>
                  <Link to={HELP_FAQS_PATH} className="help-btn help-btn-outline-sm">
                    Ir al directorio
                  </Link>
                </div>
              )}

              <div className="hkb-directory-head">
                <h2 id="hkb-dir-title">Todas las categorías</h2>
                <Link to={HELP_PATH} className="help-text-link">
                  ← Volver a Ayuda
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
                        <strong>{category.title}</strong>
                        <span className="hkb-category-desc">{category.description}</span>
                        <span className="hkb-category-count">
                          {count} {count === 1 ? "artículo" : "artículos"} →
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </main>

      <NectoFooter variant="full" />
    </div>
  );
}
