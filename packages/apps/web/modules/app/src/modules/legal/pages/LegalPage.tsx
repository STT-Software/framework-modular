import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  AdjustmentsHorizontalIcon,
  ArrowDownTrayIcon,
  PrinterIcon,
} from "@heroicons/react/24/outline";
import { NectoFooter } from "@/brand/NectoFooter";
import { NectoLogo } from "@/brand/NectoLogo";
import { ArtMark } from "@/brand/SceneArt";
import { ThemeIconButton } from "@/shell/header/theme-toggle-button";
import { PageMeta } from "@/shell/meta";
import {
  LegalAccessibilityWidget,
  loadLegalA11yPrefs,
  saveLegalA11yPrefs,
  type LegalAccessibilityPrefs,
} from "../components/LegalAccessibilityWidget";
import { LegalArticle } from "../components/LegalArticle";
import { legalDocuments } from "../documents/legalDocuments";
import { LEGAL_PATHS, LEGAL_PDF_NAME, LEGAL_PDF_URL } from "../paths";
import { cookieConsentStore } from "../stores/cookieConsent.store";
import "../styles/legal.css";

export default function LegalPage() {
  const { pathname, hash, key } = useLocation();
  const path = pathname.toLowerCase().replace(/\/$/, "");
  const legalDocument = legalDocuments.find(({ id }) => LEGAL_PATHS[id] === path) ?? legalDocuments[0];
  const titleRef = useRef<HTMLHeadingElement>(null);
  const readingBarRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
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
    let frame: number | undefined;

    const updateReading = () => {
      frame = undefined;
      const rect = article.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / rect.height));
      bar.style.transform = `scaleX(${progress})`;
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

        {/* Subtle NECTO brand watermarks flanking the reading column */}
        <div className="legal-bg-watermarks" aria-hidden="true">
          <svg className="legal-wm legal-wm-left" viewBox="0 0 120 120" fill="none">
            <ArtMark x={12} y={12} size={96} />
          </svg>
          <svg className="legal-wm legal-wm-right" viewBox="0 0 120 120" fill="none">
            <ArtMark x={12} y={12} size={96} />
          </svg>
        </div>

        <header className="legal-topbar">
          <div className="legal-topbar-inner">
            <div className="legal-brand">
              <NectoLogo width={132} height={19} />
              <span>Centro legal</span>
            </div>

            <nav className="legal-doc-tabs" aria-label="Documentos legales">
              {legalDocuments.map(({ id, title }) => (
                <NavLink key={id} to={LEGAL_PATHS[id]}>
                  {title}
                </NavLink>
              ))}
            </nav>

            <div className="legal-topbar-controls">
              <Link to="/ayuda" className="legal-help-link">
                Centro de ayuda
              </Link>
              <ThemeIconButton className="legal-theme" />
            </div>
          </div>
          <div className="legal-reading-track" aria-hidden="true">
            <span className="legal-reading-bar" ref={readingBarRef} />
          </div>
        </header>

        <LegalAccessibilityWidget
          prefs={a11y}
          onChange={handleA11yChange}
          speechText={speechText}
          documentKey={legalDocument.id}
        />

        <main className="legal-sheet">
          {/* Clean Minimal Editorial Header */}
          <header className="legal-doc-head">
            <h1 ref={titleRef} tabIndex={-1}>{legalDocument.title}</h1>
            <div className="legal-doc-meta-row">
              <p className="legal-doc-updated">
                Última actualización: {legalDocument.effectiveDate} · Versión {legalDocument.version}
              </p>

              <div className="legal-inline-actions">
                {legalDocument.id === "cookies" && (
                  <button
                    type="button"
                    className="legal-action-link"
                    onClick={() => cookieConsentStore.openPreferences()}
                  >
                    <AdjustmentsHorizontalIcon aria-hidden="true" />
                    <span>Configurar cookies</span>
                  </button>
                )}
                <a className="legal-action-link" href={LEGAL_PDF_URL} download={LEGAL_PDF_NAME}>
                  <ArrowDownTrayIcon aria-hidden="true" />
                  <span>Descargar PDF</span>
                </a>
                <button type="button" className="legal-action-link" onClick={() => window.print()}>
                  <PrinterIcon aria-hidden="true" />
                  <span>Imprimir</span>
                </button>
              </div>
            </div>
          </header>

          {/* Clean Single-Column Legal Article */}
          <div id="documento-legal" className="legal-document-body" ref={bodyRef} tabIndex={-1}>
            <LegalArticle key={legalDocument.id} legalDocument={legalDocument} />
          </div>

          {/* Calm Cross-Reference Strip to Related Legal Documents */}
          <nav className="legal-related" aria-label="Documentos relacionados del Centro legal">
            <h2 className="legal-related-heading">También en el Centro legal</h2>
            <div className="legal-related-grid">
              {legalDocuments
                .filter((doc) => doc.id !== legalDocument.id)
                .map((doc) => (
                  <Link key={doc.id} to={LEGAL_PATHS[doc.id]} className="legal-related-link">
                    <span className="legal-related-title">
                      {doc.title}
                      <span aria-hidden="true"> →</span>
                    </span>
                    <span className="legal-related-summary">{doc.summary}</span>
                  </Link>
                ))}
            </div>
          </nav>
        </main>

        <NectoFooter variant="full" />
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
