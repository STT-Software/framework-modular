import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  AdjustmentsHorizontalIcon, ArrowDownTrayIcon, DocumentTextIcon, LockClosedIcon, PrinterIcon, ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { NectoLogo } from "@/brand/NectoLogo";
import Button from "@/elements/ui/button/Button";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button";
import { PageMeta } from "@/shell/meta";
import {
  LegalAccessibilityWidget,
  loadLegalA11yPrefs,
  saveLegalA11yPrefs,
  type LegalAccessibilityPrefs,
} from "../components/LegalAccessibilityWidget";
import { LegalArticle } from "../components/LegalArticle";
import { LegalHeroArt } from "../components/LegalHeroArt";
import { legalDocuments } from "../documents/legalDocuments";
import { LEGAL_PATHS, LEGAL_PDF_NAME, LEGAL_PDF_URL } from "../paths";
import { cookieConsentStore } from "../stores/cookieConsent.store";
import "../styles/legal.css";

const documentIcons = { terms: DocumentTextIcon, privacy: LockClosedIcon, cookies: ShieldCheckIcon };

export default function LegalPage() {
  const { pathname, hash, key } = useLocation();
  const path = pathname.toLowerCase().replace(/\/$/, "");
  const legalDocument = legalDocuments.find(({ id }) => LEGAL_PATHS[id] === path) ?? legalDocuments[0];
  const titleRef = useRef<HTMLHeadingElement>(null);
  const readingBarRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [currentSection, setCurrentSection] = useState<string>();
  const [a11y, setA11y] = useState<LegalAccessibilityPrefs>(() => loadLegalA11yPrefs());

  const handleA11yChange = (next: LegalAccessibilityPrefs) => {
    setA11y(next);
    saveLegalA11yPrefs(next);
  };

  const speechText = useMemo(() => {
    const parts: string[] = [legalDocument.title, legalDocument.summary];
    for (const section of legalDocument.sections) {
      parts.push(section.title);
      for (const block of section.blocks) {
        if (block.kind === "p") parts.push(block.text);
        else if (block.kind === "list") parts.push(...block.items);
        else if (block.kind === "definitions") {
          for (const item of block.items) parts.push(`${item.term}. ${item.description}`);
        }
      }
    }
    return parts.join(". ");
  }, [legalDocument]);

  useEffect(() => {
    const target = document.getElementById(hash.slice(1));
    if (target && bodyRef.current?.contains(target)) {
      (target.querySelector("h2") ?? target).focus({ preventScroll: true });
      target.scrollIntoView({ behavior: "instant" });
      return;
    }
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [hash, key, legalDocument.id]);

  useEffect(() => {
    const article = bodyRef.current?.querySelector("article");
    const bar = readingBarRef.current;
    if (!article || !bar) return;
    const sections = [...article.querySelectorAll("section")].reverse();
    let frame: number | undefined;

    const updateReading = () => {
      frame = undefined;
      const rect = article.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / rect.height));
      bar.style.transform = `scaleX(${progress})`;
      const current = sections.find((section) => section.getBoundingClientRect().top <= 110);
      setCurrentSection(current?.id);
    };

    function queueReading() {
      frame ??= window.requestAnimationFrame(updateReading);
    }

    queueReading();
    window.addEventListener("scroll", queueReading, { passive: true });
    window.addEventListener("resize", queueReading);
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queueReading);
      window.removeEventListener("resize", queueReading);
    };
  }, [legalDocument.id]);

  return (
    <div
      className="legal-page"
      data-scale={a11y.scale}
      data-contrast={a11y.contrast}
      data-dyslexia={a11y.dyslexiaFont ? "true" : "false"}
      data-spacing={a11y.wideSpacing ? "wide" : "normal"}
      data-links={a11y.highlightLinks ? "highlight" : "normal"}
    >
      <PageMeta title={`${legalDocument.title} · Necto`} description={legalDocument.summary} />
      <div className="legal-screen">
        <Link className="legal-skip" to="#documento-legal">Saltar al documento</Link>
        <header className="legal-topbar">
          <div className="legal-wrap legal-topbar-inner">
            <div className="legal-brand">
              <NectoLogo width={132} height={19} />
              <span>Centro legal</span>
            </div>
            <div className="legal-topbar-controls">
              <LegalAccessibilityWidget
                prefs={a11y}
                onChange={handleA11yChange}
                speechText={speechText}
                documentKey={legalDocument.id}
              />
              <ThemeIconButton className="legal-theme" />
            </div>
          </div>
          <div className="legal-reading-track" aria-hidden="true">
            <span className="legal-reading-bar" ref={readingBarRef} />
          </div>
        </header>

        <main className="legal-wrap">
          <div key={legalDocument.id} className="legal-hero" data-document={legalDocument.id}>
            <div className="legal-hero-copy">
              <p className="legal-eyebrow">Documentos de Necto</p>
              <h1 ref={titleRef} tabIndex={-1}>{legalDocument.title}</h1>
              <p className="legal-summary">{legalDocument.summary}</p>
            </div>
            <div className="legal-hero-stage">
              <LegalHeroArt documentId={legalDocument.id} />
            </div>
          </div>

          <nav className="legal-documents" aria-label="Documentos legales">
            {legalDocuments.map(({ id, title }) => {
              const Icon = documentIcons[id];
              return <NavLink key={id} to={LEGAL_PATHS[id]}><Icon aria-hidden="true" />{title}</NavLink>;
            })}
          </nav>

          <section className="legal-actions" aria-labelledby="legal-actions-title">
            <div>
              <h2 id="legal-actions-title">Copia de los documentos legales</h2>
              <p>Incluye los términos, la política de privacidad y la política de cookies.</p>
            </div>
            <div className="legal-action-buttons">
              {legalDocument.id === "cookies" && (
                <Button
                  variant="outline"
                  className="legal-print-button"
                  startIcon={<AdjustmentsHorizontalIcon className="size-5" aria-hidden="true" />}
                  onClick={() => cookieConsentStore.openPreferences()}
                >
                  Configurar cookies
                </Button>
              )}
              <a className="legal-download" href={LEGAL_PDF_URL} download={LEGAL_PDF_NAME}>
                <ArrowDownTrayIcon aria-hidden="true" /> Descargar PDF
              </a>
              <Button
                variant="outline"
                className="legal-print-button"
                startIcon={<PrinterIcon className="size-5" aria-hidden="true" />}
                onClick={() => window.print()}
              >
                Imprimir
              </Button>
            </div>
          </section>

          <div className="legal-document" ref={bodyRef}>
            <aside className="legal-contents">
              <nav aria-labelledby="legal-contents-title">
                <h2 id="legal-contents-title">En este documento</h2>
                <ul>
                  {legalDocument.sections.map(({ id, title }) => (
                    <li key={id}>
                      <Link to={`#${id}`} aria-current={currentSection === id ? "location" : undefined}>
                        {title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </aside>
            <div id="documento-legal" className="legal-document-body" tabIndex={-1}>
              <LegalArticle key={legalDocument.id} legalDocument={legalDocument} />
            </div>
          </div>

          <footer className="legal-footer">
            <Link to={pathname}>Volver arriba ↑</Link>
          </footer>
        </main>
      </div>

      <div className="legal-print">
        <header className="legal-print-heading">
          <div className="legal-print-brand">
            <NectoLogo width={161} height={23} />
            <span>Propuesta para revisión</span>
          </div>
          <h1>Centro legal de Necto</h1>
          <p>Las condiciones de pagos y suscripciones están pendientes de definición.</p>
        </header>
        {legalDocuments.map((doc) => <LegalArticle key={doc.id} legalDocument={doc} print />)}
      </div>
    </div>
  );
}
