import type { ReactNode } from "react";
import { Link } from "react-router";
import { NectoLogo } from "./NectoLogo";
import "./necto-footer.css";

const FOOTER_WHATSAPP_URL =
  "https://api.whatsapp.com/send?phone=573145793333&text=Hola!%20Necesito%20ayuda%20con%20Necto";

const FOOTER_SUPPORT_EMAIL = "soporte@necto.co";

export interface NectoFooterProps {
  /** "full": editorial footer for public/help/legal pages. "compact": sleek horizontal bar for app shells. */
  variant?: "full" | "compact";
  /** Optional status slot displayed on the right side in compact mode (e.g. live status in BusinessAppShell). */
  statusSlot?: ReactNode;
  /** Whether to show a smooth "Volver arriba" action in full mode (default: true). */
  showBackToTop?: boolean;
  /** Optional extra class name for host layout positioning (e.g. mt-auto). */
  className?: string;
}

/**
 * Minimal monoline NECTO ecosystem line-art resting quietly along the footer hairline.
 * Uses simple geometric outlines (modular frames, orbital arc, dotted links, and 4-point sparkles)
 * in white and NECTO cyan (#97D6DF) with zero visual clutter.
 */
function NectoFooterArt() {
  return (
    <svg
      className="nf-art"
      viewBox="0 0 420 176"
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle orbital arc & dotted connectors */}
      <path className="nf-art-orbit" d="M26 168A182 182 0 0 1 394 168" />
      <path className="nf-art-dot" d="M126 106Q144 96 162 102M266 96Q284 90 300 100" />

      {/* 4-point brand sparkles */}
      <path className="nf-art-spark" d="M62 66l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8Z" />
      <path className="nf-art-spark-cyan" d="M352 46l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />

      {/* Left modular frame: business storefront */}
      <rect className="nf-art-line" x="48" y="92" width="78" height="82" rx="12" />
      <path className="nf-art-line" d="M48 112h78" />
      <circle className="nf-art-accent" cx="62" cy="102" r="2.2" />
      <circle className="nf-art-cyan-dot" cx="71" cy="102" r="2.2" />
      <rect className="nf-art-soft" x="62" y="124" width="50" height="14" rx="5" />
      <path className="nf-art-line" d="M62 152h32M62 162h22" />

      {/* Center modular frame: Necto core platform */}
      <rect className="nf-art-line-strong" x="158" y="42" width="110" height="132" rx="16" />
      <path className="nf-art-line" d="M158 70h110" />
      {/* Minimal N mark outline inside header */}
      <path className="nf-art-cyan" d="M174 61v-10l9 10v-10" />
      <path className="nf-art-line" d="M196 54h40M196 60h26" />
      {/* Clean interior modules grid */}
      <rect className="nf-art-soft" x="174" y="84" width="35" height="32" rx="8" />
      <rect className="nf-art-soft" x="217" y="84" width="35" height="32" rx="8" />
      <path className="nf-art-cyan" d="m186 100 4 4 7-7.5" />
      <circle className="nf-art-line" cx="234.5" cy="100" r="7" />
      <path className="nf-art-line" d="M234.5 96.5v3.5l2.5 1.5" />
      <rect className="nf-art-soft" x="174" y="128" width="78" height="22" rx="7" />
      <path className="nf-art-line" d="M184 139h42" />
      <circle className="nf-art-accent" cx="240" cy="139" r="3" />

      {/* Right modular frame: orders & queues */}
      <rect className="nf-art-line" x="298" y="80" width="84" height="94" rx="12" />
      <path className="nf-art-line" d="M298 102h84" />
      <path className="nf-art-cyan" d="M312 91h28" />
      <rect className="nf-art-soft" x="312" y="114" width="56" height="18" rx="6" />
      <rect className="nf-art-soft" x="312" y="140" width="56" height="18" rx="6" />
      <circle className="nf-art-cyan-dot" cx="322" cy="123" r="2.2" />
      <circle className="nf-art-accent" cx="322" cy="149" r="2.2" />
    </svg>
  );
}

export function NectoFooter({
  variant = "full",
  statusSlot,
  showBackToTop = true,
  className,
}: NectoFooterProps) {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (variant === "compact") {
    return (
      <footer className={`necto-footer necto-footer--compact${className ? ` ${className}` : ""}`}>
        <div className="nf-compact-inner">
          <div className="nf-compact-brand">
            <span className="nf-logo">
              <NectoLogo width={104} height={15} />
            </span>
            <span className="nf-compact-tagline">Conecta. Comparte. Crece.</span>
          </div>

          <nav className="nf-compact-nav" aria-label="Enlaces institucionales">
            <Link to="/ayuda">Centro de ayuda</Link>
            <Link to="/terminos">Términos</Link>
            <Link to="/privacidad">Privacidad</Link>
            <Link to="/cookies">Cookies</Link>
          </nav>

          <div className="nf-compact-meta">
            {statusSlot && <span className="nf-compact-status">{statusSlot}</span>}
            <span className="nf-copy">© 2026 Necto</span>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className={`necto-footer necto-footer--full${className ? ` ${className}` : ""}`}>
      <div className="nf-inner">
        <div className="nf-top">
          <div className="nf-columns">
            <div className="nf-col">
              <h2>Plataforma</h2>
              <ul>
                <li>
                  <Link to="/ayuda">Centro de ayuda</Link>
                </li>
                <li>
                  <Link to="/ayuda/preguntas">Preguntas frecuentes</Link>
                </li>
                <li>
                  <Link to="/ayuda#guias">Guías paso a paso</Link>
                </li>
              </ul>
            </div>

            <div className="nf-col">
              <h2>Legal</h2>
              <ul>
                <li>
                  <Link to="/terminos">Términos y Condiciones</Link>
                </li>
                <li>
                  <Link to="/privacidad">Política de Privacidad</Link>
                </li>
                <li>
                  <Link to="/cookies">Política de Cookies</Link>
                </li>
              </ul>
            </div>

            <div className="nf-col">
              <h2>Contacto</h2>
              <ul>
                <li>
                  <a href={FOOTER_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                    WhatsApp de soporte
                  </a>
                </li>
                <li>
                  <a href={`mailto:${FOOTER_SUPPORT_EMAIL}`}>{FOOTER_SUPPORT_EMAIL}</a>
                </li>
                <li className="nf-col-plain">Colombia</li>
              </ul>
            </div>
          </div>

          <div className="nf-brand-showcase">
            <div className="nf-brand-head">
              <span className="nf-logo">
                <NectoLogo width={148} height={21} />
              </span>
              <p>Conecta. Comparte. Crece.</p>
            </div>
            <NectoFooterArt />
          </div>
        </div>

        <div className="nf-bottom">
          <span className="nf-copy">© 2026 Necto. Todos los derechos reservados.</span>
          {showBackToTop && (
            <button type="button" className="nf-top-btn" onClick={scrollToTop}>
              Volver arriba ↑
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
