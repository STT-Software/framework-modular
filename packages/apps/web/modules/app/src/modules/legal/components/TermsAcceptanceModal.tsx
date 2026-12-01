import { Fragment, useEffect, useId, useRef, useState } from "react";
import { ArtMark } from "@/brand/SceneArt";
import { legalDocuments, type LegalBlock } from "../documents/legalDocuments";
import { LEGAL_PATHS, type LegalDocumentId } from "../paths";
import "../styles/legal-overlays.css";

interface TermsAcceptanceModalProps {
  open: boolean;
  onAccept: () => void;
  onReject: () => void;
  onClose: () => void;
}

const termsDocument = legalDocuments.find((doc) => doc.id === "terms") ?? legalDocuments[0];

const MODAL_CROSS_REFS: Record<string, LegalDocumentId> = {
  "política de privacidad": "privacy",
  "política de cookies": "cookies",
};

const MODAL_RICH_PATTERN =
  /([\w.+-]+@[\w.-]+\.[a-z]{2,}|Política de Privacidad|Política de Cookies)/gi;

function ContactText({ text }: { text: string }) {
  return (
    <>
      {text.split(MODAL_RICH_PATTERN).map((part, index) => {
        if (!part) return null;

        if (/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(part)) {
          return (
            <a key={index} href={`mailto:${part}`} className="nl-mailto-link">
              {part}
            </a>
          );
        }

        const targetId = MODAL_CROSS_REFS[part.toLowerCase()];
        if (targetId) {
          return (
            <a
              key={index}
              href={LEGAL_PATHS[targetId]}
              target="_blank"
              rel="noopener noreferrer"
              className="nl-mailto-link"
            >
              {part}
            </a>
          );
        }

        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

function TermsBlock({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case "p":
      return (
        <p>
          <ContactText text={block.text} />
        </p>
      );
    case "list":
      return (
        <ul>
          {block.items.map((item) => (
            <li key={item}>
              <ContactText text={item} />
            </li>
          ))}
        </ul>
      );
    case "definitions":
      return (
        <dl>
          {block.items.map(({ term, description }) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>
                <ContactText text={description} />
              </dd>
            </div>
          ))}
        </dl>
      );
  }
}

/**
 * In-place Terms and Conditions acceptance modal for registration.
 * Reads directly from `legalDocuments.ts`. The Accept button unlocks once the person
 * scrolls to the end of the document, automatically toggling the registration switch on accept.
 */
export function TermsAcceptanceModal({ open, onAccept, onReject, onClose }: TermsAcceptanceModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const [atBottom, setAtBottom] = useState(false);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setAtBottom(false);
      setHasReachedEnd(false);
      if (!dialog.open) dialog.showModal();

      const frame = window.requestAnimationFrame(() => {
        const scroller = scrollRef.current;
        if (!scroller) return;
        scroller.scrollTop = 0;
        const hasMeasurableHeight = scroller.clientHeight > 0 && scroller.scrollHeight > 0;
        const alreadyFits = hasMeasurableHeight && scroller.scrollHeight - scroller.clientHeight <= 8;
        setAtBottom(alreadyFits);
        setHasReachedEnd(alreadyFits);
      });

      return () => window.cancelAnimationFrame(frame);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleScroll = () => {
    const scroller = scrollRef.current;
    if (!scroller || scroller.clientHeight === 0) return;
    const remaining = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    const reached = remaining <= 20;
    setAtBottom(reached);
    if (reached) setHasReachedEnd(true);
  };

  const handleCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    onClose();
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="necto-legal-dialog nt-terms-dialog"
      aria-labelledby={`${baseId}-title`}
      aria-describedby={`${baseId}-subtitle`}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      <div className="nl-dialog-surface">
        <header className="nl-dialog-header">
          <div className="nl-dialog-title-group">
            <div className="nl-brand-badge" aria-hidden="true">
              <svg viewBox="0 0 28 28" width="22" height="22">
                <ArtMark x={2} y={2} size={24} />
              </svg>
            </div>
            <div>
              <h2 id={`${baseId}-title`} className="nl-dialog-title">
                {termsDocument.title}
              </h2>
              <p id={`${baseId}-subtitle`} className="nl-dialog-subtitle">
                Tu acuerdo con Necto · Versión {termsDocument.version} · Vigencia: {termsDocument.effectiveDate}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="nl-dialog-close"
            aria-label="Cerrar términos y condiciones"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="nt-scroll-shell" data-at-bottom={atBottom ? "true" : "false"}>
          <div
            ref={scrollRef}
            className="nt-scroll-body"
            tabIndex={0}
            aria-label="Contenido de Términos y Condiciones"
            onScroll={handleScroll}
          >
            <p className="nt-intro">
              Bienvenido a Necto. {termsDocument.summary}
            </p>

            {termsDocument.sections.map((section) => (
              <section key={section.id} className="nt-section">
                <h3>{section.title}</h3>
                {section.blocks.map((block, index) => (
                  <TermsBlock key={index} block={block} />
                ))}
              </section>
            ))}
          </div>
          <div className="nt-scroll-fade" aria-hidden="true" />
        </div>

        <footer className="nl-dialog-footer nt-terms-footer">
          <p className="nt-scroll-hint" data-ready={hasReachedEnd ? "true" : "false"}>
            <i aria-hidden="true" />
            <span>
              {hasReachedEnd
                ? "Has llegado al final del documento."
                : "Desliza hasta el final del documento para aceptar."}
            </span>
          </p>

          <div className="nl-dialog-actions">
            <button type="button" className="nc-btn nc-btn-secondary" onClick={onReject}>
              Rechazar
            </button>
            {hasReachedEnd && (
              <button type="button" className="nc-btn nc-btn-primary nt-accept-btn" onClick={onAccept}>
                Aceptar
              </button>
            )}
          </div>
        </footer>
      </div>
    </dialog>
  );
}
