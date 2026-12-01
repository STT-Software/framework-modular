import { useEffect, useId, useRef, useState } from "react";

export type LegalTextScale = 100 | 125 | 150 | 175 | 200;
export type LegalContrastMode = "standard" | "sepia" | "high";

export interface LegalAccessibilityPrefs {
  scale: LegalTextScale;
  contrast: LegalContrastMode;
  dyslexiaFont: boolean;
  wideSpacing: boolean;
  readingGuide: boolean;
  highlightLinks: boolean;
}

export const DEFAULT_LEGAL_A11Y: LegalAccessibilityPrefs = {
  scale: 100,
  contrast: "standard",
  dyslexiaFont: false,
  wideSpacing: false,
  readingGuide: false,
  highlightLinks: false,
};

const VALID_SCALES: readonly LegalTextScale[] = [100, 125, 150, 175, 200];
const STORAGE_KEY = "necto:legal-a11y-v2";

export function loadLegalA11yPrefs(): LegalAccessibilityPrefs {
  if (typeof window === "undefined") return DEFAULT_LEGAL_A11Y;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LEGAL_A11Y;
    const parsed = JSON.parse(raw) as Partial<LegalAccessibilityPrefs>;
    const scale = VALID_SCALES.includes(parsed.scale as LegalTextScale)
      ? (parsed.scale as LegalTextScale)
      : 100;
    const contrast: LegalContrastMode =
      parsed.contrast === "sepia" || parsed.contrast === "high" ? parsed.contrast : "standard";
    return {
      scale,
      contrast,
      dyslexiaFont: Boolean(parsed.dyslexiaFont),
      wideSpacing: Boolean(parsed.wideSpacing),
      readingGuide: Boolean(parsed.readingGuide),
      highlightLinks: Boolean(parsed.highlightLinks),
    };
  } catch {
    return DEFAULT_LEGAL_A11Y;
  }
}

export function saveLegalA11yPrefs(prefs: LegalAccessibilityPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore restricted storage errors.
  }
}

interface LegalAccessibilityWidgetProps {
  prefs: LegalAccessibilityPrefs;
  onChange: (next: LegalAccessibilityPrefs) => void;
  speechText: string;
  documentKey: string;
}

/**
 * Ergonomic WCAG 2.1 / 2.2 Accessibility Drawer for the Legal Center:
 * - Spanish text-to-speech reader (play/pause/stop) via native Web Speech API.
 * - Proportional Resize Text (100% -> 200%, WCAG 1.4.4) with large A-/A+ controls.
 * - Visual reading presets: Standard NECTO, Warm Sepia (glare reduction), and clean AAA High Contrast.
 * - Interactive reading aids: horizontal cursor Reading Guide, WCAG 1.4.12 Text Spacing,
 *   unambiguous dyslexia-friendly typography, and clear link highlighting.
 */
export function LegalAccessibilityWidget({
  prefs,
  onChange,
  speechText,
  documentKey,
}: LegalAccessibilityWidgetProps) {
  const [open, setOpen] = useState(false);
  const [speechState, setSpeechState] = useState<"idle" | "speaking" | "paused">("idle");
  const [guideY, setGuideY] = useState<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const baseId = useId();

  const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  const activeCount =
    (prefs.scale !== 100 ? 1 : 0) +
    (prefs.contrast !== "standard" ? 1 : 0) +
    (prefs.dyslexiaFont ? 1 : 0) +
    (prefs.wideSpacing ? 1 : 0) +
    (prefs.readingGuide ? 1 : 0) +
    (prefs.highlightLinks ? 1 : 0);

  // Stop speech when switching document or unmounting
  useEffect(() => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    setSpeechState("idle");
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [documentKey, speechSupported]);

  // Escape closes drawer + moves focus to close button on open
  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  // Cursor-following horizontal reading ruler for dyslexia / focus aid
  useEffect(() => {
    if (!prefs.readingGuide) {
      setGuideY(null);
      return;
    }
    const handleMove = (event: PointerEvent) => {
      setGuideY(event.clientY);
    };
    const handleLeave = () => setGuideY(null);
    window.addEventListener("pointermove", handleMove, { passive: true });
    window.addEventListener("pointerleave", handleLeave);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerleave", handleLeave);
    };
  }, [prefs.readingGuide]);

  const update = (patch: Partial<LegalAccessibilityPrefs>) => {
    onChange({ ...prefs, ...patch });
  };

  const scaleIndex = VALID_SCALES.indexOf(prefs.scale);

  const stepScale = (delta: -1 | 1) => {
    const next = VALID_SCALES[Math.max(0, Math.min(VALID_SCALES.length - 1, scaleIndex + delta))];
    update({ scale: next });
  };

  const handleToggleSpeech = () => {
    if (!speechSupported) return;
    const synth = window.speechSynthesis;

    if (speechState === "speaking") {
      synth.pause();
      setSpeechState("paused");
      return;
    }

    if (speechState === "paused") {
      synth.resume();
      setSpeechState("speaking");
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = "es-CO";
    utterance.rate = 0.98;
    utterance.onend = () => setSpeechState("idle");
    utterance.onerror = () => setSpeechState("idle");
    synth.speak(utterance);
    setSpeechState("speaking");
  };

  const handleStopSpeech = () => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    setSpeechState("idle");
  };

  const handleReset = () => {
    handleStopSpeech();
    onChange(DEFAULT_LEGAL_A11Y);
  };

  return (
    <>
      <button
        type="button"
        className="legal-reading-toggle"
        aria-expanded={open}
        aria-controls={`${baseId}-drawer`}
        data-active={activeCount > 0 || speechState !== "idle" ? "true" : "false"}
        onClick={() => setOpen(true)}
      >
        <svg className="legal-a11y-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="4.5" r="2" />
          <path d="M5 8.5h14M12 8.5v5.5m0 0-3.5 6m3.5-6 3.5 6" />
        </svg>
        <span>Accesibilidad</span>
        {activeCount > 0 && <span className="legal-a11y-count">{activeCount}</span>}
      </button>

      {/* Horizontal Reading Guide Band */}
      {prefs.readingGuide && guideY !== null && (
        <div
          className="legal-reading-guide"
          style={{ transform: `translateY(${guideY - 26}px)` }}
          aria-hidden="true"
        />
      )}

      {/* Ergonomic Slide-Over Drawer */}
      {open && (
        <div className="legal-a11y-layer">
          <div className="legal-a11y-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
          <aside
            id={`${baseId}-drawer`}
            className="legal-a11y-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-title`}
          >
            <header className="legal-a11y-drawer-head">
              <div className="legal-a11y-drawer-brand">
                <span className="legal-a11y-drawer-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="4.5" r="2" />
                    <path d="M5 8.5h14M12 8.5v5.5m0 0-3.5 6m3.5-6 3.5 6" />
                  </svg>
                </span>
                <div>
                  <h2 id={`${baseId}-title`}>Accesibilidad</h2>
                  <p>Ajustes de lectura · Estándar WCAG 2.1</p>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                className="legal-a11y-close"
                aria-label="Cerrar panel de accesibilidad"
                onClick={() => setOpen(false)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6 18 18M18 6 6 18" />
                </svg>
              </button>
            </header>

            <div className="legal-a11y-drawer-body">
              {/* 1. Audio Reader (Text-to-Speech) */}
              {speechSupported && (
                <section className="legal-a11y-audio-card" aria-label="Lectura en voz alta">
                  <div className="legal-a11y-audio-copy">
                    <h3>Escuchar documento</h3>
                    <p>
                      {speechState === "speaking"
                        ? "Leyendo el documento en voz alta…"
                        : speechState === "paused"
                          ? "Lectura en pausa."
                          : "Reproduce el texto legal completo en español."}
                    </p>
                  </div>
                  <div className="legal-a11y-audio-actions">
                    <button
                      type="button"
                      className="legal-a11y-audio-primary"
                      onClick={handleToggleSpeech}
                    >
                      {speechState === "speaking"
                        ? "Pausar"
                        : speechState === "paused"
                          ? "Continuar"
                          : "Escuchar"}
                    </button>
                    {speechState !== "idle" && (
                      <button
                        type="button"
                        className="legal-a11y-audio-stop"
                        onClick={handleStopSpeech}
                      >
                        Detener
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* 2. Proportional Text Size Stepper (100% -> 200%, WCAG 1.4.4) */}
              <section className="legal-a11y-section" aria-label="Tamaño de texto">
                <div className="legal-a11y-section-head">
                  <h3>Tamaño de texto</h3>
                  <span className="legal-a11y-value">{prefs.scale}%</span>
                </div>
                <div className="legal-a11y-stepper">
                  <button
                    type="button"
                    className="legal-a11y-step-btn"
                    disabled={scaleIndex <= 0}
                    aria-label="Reducir tamaño de texto"
                    onClick={() => stepScale(-1)}
                  >
                    A−
                  </button>
                  <div className="legal-a11y-scale-track" aria-hidden="true">
                    {VALID_SCALES.map((step) => (
                      <span key={step} data-filled={prefs.scale >= step ? "true" : "false"} />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="legal-a11y-step-btn"
                    disabled={scaleIndex >= VALID_SCALES.length - 1}
                    aria-label="Aumentar tamaño de texto"
                    onClick={() => stepScale(1)}
                  >
                    A+
                  </button>
                </div>
              </section>

              {/* 3. Visual Contrast Presets */}
              <section className="legal-a11y-section" aria-label="Contraste y fondo">
                <div className="legal-a11y-section-head">
                  <h3>Contraste y color</h3>
                </div>
                <div className="legal-a11y-presets" role="group" aria-label="Modo de contraste">
                  <button
                    type="button"
                    className="legal-a11y-preset"
                    aria-pressed={prefs.contrast === "standard"}
                    onClick={() => update({ contrast: "standard" })}
                  >
                    <span className="legal-swatch swatch-standard" aria-hidden="true">Aa</span>
                    <span>Estándar</span>
                  </button>
                  <button
                    type="button"
                    className="legal-a11y-preset"
                    aria-pressed={prefs.contrast === "sepia"}
                    onClick={() => update({ contrast: "sepia" })}
                  >
                    <span className="legal-swatch swatch-sepia" aria-hidden="true">Aa</span>
                    <span>Sepia</span>
                  </button>
                  <button
                    type="button"
                    className="legal-a11y-preset"
                    aria-pressed={prefs.contrast === "high"}
                    onClick={() => update({ contrast: "high" })}
                  >
                    <span className="legal-swatch swatch-high" aria-hidden="true">Aa</span>
                    <span>Alto AAA</span>
                  </button>
                </div>
              </section>

              {/* 4. Interactive Reading Aid Tiles (2x2 Grid) */}
              <section className="legal-a11y-section" aria-label="Ayudas de lectura">
                <div className="legal-a11y-section-head">
                  <h3>Ayudas de lectura</h3>
                </div>
                <div className="legal-a11y-tiles">
                  <button
                    type="button"
                    className="legal-a11y-tile"
                    aria-pressed={prefs.readingGuide}
                    onClick={() => update({ readingGuide: !prefs.readingGuide })}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 9h18M3 15h18M6 12h12" />
                    </svg>
                    <strong>Guía de lectura</strong>
                    <span>Resalta la línea bajo el cursor</span>
                  </button>

                  <button
                    type="button"
                    className="legal-a11y-tile"
                    aria-pressed={prefs.wideSpacing}
                    onClick={() => update({ wideSpacing: !prefs.wideSpacing })}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 6h16M4 12h16M4 18h16M8 3l-2 3 2 3M16 15l2 3-2 3" />
                    </svg>
                    <strong>Espaciado amplio</strong>
                    <span>Más aire entre líneas y letras</span>
                  </button>

                  <button
                    type="button"
                    className="legal-a11y-tile"
                    aria-pressed={prefs.dyslexiaFont}
                    onClick={() => update({ dyslexiaFont: !prefs.dyslexiaFont })}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 19 10 5l6 14M6.5 14h7M17 13.5c0-1.5 1.1-2.5 2.5-2.5s2.5 1 2.5 2.5V19h-5v-2.5h5" />
                    </svg>
                    <strong>Fuente clara</strong>
                    <span>Trazos legibles para dislexia</span>
                  </button>

                  <button
                    type="button"
                    className="legal-a11y-tile"
                    aria-pressed={prefs.highlightLinks}
                    onClick={() => update({ highlightLinks: !prefs.highlightLinks })}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M10 14a4 4 0 0 1 0-5.7l2.5-2.5a4 4 0 1 1 5.7 5.7l-1.2 1.2M14 10a4 4 0 0 1 0 5.7l-2.5 2.5a4 4 0 1 1-5.7-5.7l1.2-1.2" />
                    </svg>
                    <strong>Resaltar enlaces</strong>
                    <span>Subrayado claro y visible</span>
                  </button>
                </div>
              </section>
            </div>

            <footer className="legal-a11y-drawer-foot">
              <button
                type="button"
                className="legal-a11y-reset-full"
                disabled={activeCount === 0 && speechState === "idle"}
                onClick={handleReset}
              >
                Restablecer ajustes
              </button>
            </footer>
          </aside>
        </div>
      )}
    </>
  );
}
