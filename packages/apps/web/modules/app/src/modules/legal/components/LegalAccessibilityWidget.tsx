import { useEffect, useId, useRef, useState } from "react";
import { LegalSwitch } from "./LegalSwitch";
import "../styles/legal-overlays.css";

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
 * Calm, spacious WCAG 2.1 Accessibility Drawer for the Legal Center:
 * - Iconic mid-right floating trigger visible only on legal pages.
 * - Proportional Resize Text (100% -> 200%, WCAG 1.4.4).
 * - Spanish text-to-speech reader (play/pause/stop) via Web Speech API.
 * - Serene contrast selector (Standard, Sepia, High AAA).
 * - Single-column reading aid switches (Reading Guide, Wide Spacing, Clear Font, Highlight Links).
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
  const fabRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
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

  // Escape closes drawer + moves focus between FAB and close button
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();
      const handleKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") setOpen(false);
      };
      document.addEventListener("keydown", handleKey);
      return () => document.removeEventListener("keydown", handleKey);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      fabRef.current?.focus();
    }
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

  const readingAids: Array<{
    key: "readingGuide" | "wideSpacing" | "dyslexiaFont" | "highlightLinks";
    label: string;
    description: string;
    checked: boolean;
  }> = [
    {
      key: "readingGuide",
      label: "Guía de lectura",
      description: "Resalta la línea donde está el cursor",
      checked: prefs.readingGuide,
    },
    {
      key: "wideSpacing",
      label: "Espaciado amplio",
      description: "Más espacio entre líneas y letras",
      checked: prefs.wideSpacing,
    },
    {
      key: "dyslexiaFont",
      label: "Fuente clara",
      description: "Letras más fáciles de distinguir",
      checked: prefs.dyslexiaFont,
    },
    {
      key: "highlightLinks",
      label: "Resaltar enlaces",
      description: "Subrayado claro en cada enlace",
      checked: prefs.highlightLinks,
    },
  ];

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        className="legal-a11y-fab"
        aria-label="Abrir opciones de accesibilidad"
        title="Opciones de accesibilidad"
        aria-expanded={open}
        aria-controls={`${baseId}-drawer`}
        data-active={activeCount > 0 || speechState !== "idle" ? "true" : "false"}
        data-hidden={open ? "true" : "false"}
        onClick={() => setOpen(true)}
      >
        <svg className="legal-a11y-fab-icon" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="16.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="20" cy="12" r="2.9" fill="currentColor" />
          <path
            d="M11.6 17.4c-.9-.2-1.6.4-1.6 1.2 0 .6.4 1.1 1 1.3l5.5 1.3v4.4l-2.6 5.9c-.3.7 0 1.6.8 1.9.7.3 1.5 0 1.8-.8l2.6-5.4h1.8l2.6 5.4c.3.7 1.1 1.1 1.8.8.7-.3 1.1-1.1.8-1.9l-2.6-5.9v-4.4l5.5-1.3c.6-.2 1-.7 1-1.3 0-.8-.7-1.4-1.6-1.2l-7.4 1.4h-1.6l-7.4-1.4Z"
            fill="currentColor"
          />
        </svg>
        {activeCount > 0 && <span className="legal-a11y-fab-badge">{activeCount}</span>}
      </button>

      {/* Horizontal Reading Guide Band */}
      {prefs.readingGuide && guideY !== null && (
        <div
          className="legal-reading-guide"
          style={{ transform: `translateY(${guideY - 26}px)` }}
          aria-hidden="true"
        />
      )}

      {/* Calm, Spacious Slide-Over Accessibility Panel */}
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
              <div>
                <h2 id={`${baseId}-title`}>Accesibilidad</h2>
                <p>Ajusta la página para leer con comodidad</p>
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
              {/* 1. Proportional Text Size (100% -> 200%, WCAG 1.4.4) */}
              <section className="legal-a11y-group" aria-label="Tamaño de texto">
                <div className="legal-a11y-group-head">
                  <h3>Tamaño de texto</h3>
                  <span className="legal-a11y-scale-label" aria-live="polite">
                    {prefs.scale}%
                  </span>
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

              {/* 2. Calm Text-to-Speech Row */}
              {speechSupported && (
                <section className="legal-a11y-group legal-a11y-audio-row" aria-label="Lectura en voz alta">
                  <div className="legal-a11y-row-copy">
                    <h3>Escuchar documento</h3>
                    <p aria-live="polite">
                      {speechState === "speaking"
                        ? "Leyendo en voz alta…"
                        : speechState === "paused"
                          ? "Lectura en pausa"
                          : "Lectura en voz alta en español"}
                    </p>
                  </div>
                  <div className="legal-a11y-audio-actions">
                    <button
                      type="button"
                      className="legal-a11y-audio-btn"
                      data-playing={speechState === "speaking" ? "true" : "false"}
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

              {/* 3. Contrast Segmented Control */}
              <section className="legal-a11y-group" aria-label="Contraste y fondo">
                <div className="legal-a11y-group-head">
                  <h3>Contraste</h3>
                </div>
                <div className="legal-a11y-segment" role="group" aria-label="Modo de contraste">
                  <button
                    type="button"
                    className="legal-a11y-segment-btn"
                    aria-pressed={prefs.contrast === "standard"}
                    onClick={() => update({ contrast: "standard" })}
                  >
                    <span className="legal-dot dot-standard" aria-hidden="true" />
                    <span>Estándar</span>
                  </button>
                  <button
                    type="button"
                    className="legal-a11y-segment-btn"
                    aria-pressed={prefs.contrast === "sepia"}
                    onClick={() => update({ contrast: "sepia" })}
                  >
                    <span className="legal-dot dot-sepia" aria-hidden="true" />
                    <span>Sepia</span>
                  </button>
                  <button
                    type="button"
                    className="legal-a11y-segment-btn"
                    aria-pressed={prefs.contrast === "high"}
                    onClick={() => update({ contrast: "high" })}
                  >
                    <span className="legal-dot dot-high" aria-hidden="true" />
                    <span>Alto</span>
                  </button>
                </div>
              </section>

              {/* 4. Clean Single-Column Reading Aid Switches */}
              <section className="legal-a11y-group" aria-label="Ayudas de lectura">
                <div className="legal-a11y-group-head">
                  <h3>Ayudas de lectura</h3>
                </div>
                <div className="legal-a11y-switch-list">
                  {readingAids.map((item) => {
                    const labelId = `${baseId}-${item.key}`;
                    return (
                      <div key={item.key} className="legal-a11y-switch-row">
                        <div className="legal-a11y-row-copy">
                          <span id={labelId} className="legal-a11y-row-title">
                            {item.label}
                          </span>
                          <p>{item.description}</p>
                        </div>
                        <LegalSwitch
                          checked={item.checked}
                          size="md"
                          ariaLabelledBy={labelId}
                          onChange={(checked) => update({ [item.key]: checked })}
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            <footer className="legal-a11y-drawer-foot">
              <button
                type="button"
                className="legal-a11y-reset"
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
