import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { Alert } from "@/elements/ui/alert";
import { Button } from "@/elements/ui/button";
import type { Profile } from "../api/onboardingApi";
import { ProfileGate } from "../components/ProfileGate";
import { ProfileSetupLayout } from "../components/ProfileSetupLayout";
import { nextOnboardingPath } from "../flow";
import { serviceErrorMessage } from "../serviceErrors";
import { READY_STEP_PATH, SOURCE_STEP_PATH } from "../paths";
import { SOURCE_OPTIONS, SourceIcon, type SourceId } from "../sources";
import { SourceArt } from "../scenes/SetupArt";
import { onboardingProfileStore } from "../stores/onboardingProfile.store";
import { preloadReadyPage } from "./loaders";

const HEADING_ID = "source-heading";
/** Cuánto se ve el "¡Listo!" antes de pasar a la pantalla final. */
const ENTER_READY_DELAY_MS = 1500;

type Phase = "editing" | "saving" | "done";

function SourceForm({ initialSources }: { initialSources: SourceId[] }) {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Older profiles can have multiple sources. The current form and service accept at most one.
  const [selected, setSelected] = useState<SourceId | null>(initialSources[0] ?? null);
  const [formError, setFormError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("editing");

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // Con el perfil guardado se muestra "¡Listo!" un momento y se pasa a la pantalla final (que lleva al workspace).
  useEffect(() => {
    if (phase !== "done") return;
    // The final screen is downloaded while "¡Listo!" is shown.
    preloadReadyPage();
    const timer = window.setTimeout(() => navigate(READY_STEP_PATH, { replace: true }), ENTER_READY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [phase, navigate]);

  function selectSource(id: SourceId) {
    setSelected(id);
    setFormError(null);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (selected) void save(selected);
  }

  async function save(source: SourceId | null) {
    if (phase !== "editing") return;
    setFormError(null);
    setPhase("saving");
    try {
      await onboardingProfileStore.saveSources(source ? [source] : []);
      setSelected(source);
      setPhase("done");
    } catch (error) {
      setFormError(serviceErrorMessage(error));
      setPhase("editing");
    }
  }

  const busy = phase !== "editing";

  return (
    <>
      <p className="ob-setup-eyebrow">Pregunta opcional</p>
      <h1 id={HEADING_ID} ref={headingRef} tabIndex={-1}>
        ¿Dónde nos conociste?
      </h1>
      <p className="ob-setup-description">Elige una opción o pulsa «Omitir» para continuar.</p>
      <form onSubmit={handleSubmit} noValidate className="ob-setup-form">
        <fieldset className="ob-setup-sources" aria-labelledby={HEADING_ID} disabled={busy}>
          <div className="ob-setup-choice-grid">
            {SOURCE_OPTIONS.map((option) => (
              <label key={option.id} className="ob-setup-choice">
                <input
                  type="radio"
                  name="source"
                  value={option.id}
                  checked={selected === option.id}
                  onChange={() => selectSource(option.id)}
                />
                <span className="ob-setup-app-icon" aria-hidden="true">
                  <SourceIcon id={option.id} />
                </span>
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {formError && (
          <div className="ob-setup-alert" aria-live="polite">
            <Alert variant="error" title="No pudimos guardar tus respuestas" message={formError} />
          </div>
        )}
        <div className="ob-setup-actions">
          {phase === "editing" && (
            <button type="button" className="ob-setup-skip" onClick={() => void save(null)}>
              Omitir
            </button>
          )}
          <Button type="submit" loading={phase === "saving"} disabled={busy || !selected} className="ob-setup-primary">
            {phase === "done" ? (
              "Completado ✓"
            ) : (
              <>
                Finalizar <span aria-hidden="true">→</span>
              </>
            )}
          </Button>
        </div>
        {phase === "done" && (
          <p className="ob-setup-success" role="status">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m5 12 4 4L19 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {selected ? "¡Listo! Gracias por contarnos." : "¡Listo!"}
          </p>
        )}
      </form>
    </>
  );
}

/**
 * Decide con el perfil tal como estaba al abrir la pantalla (una foto, no el valor en vivo):
 * al guardar, el perfil pasa a "completo" y eso no debe sacar a la persona antes de ver el "¡Listo!".
 */
function SourceStep({ loaded }: { loaded: Profile }) {
  const [initial] = useState(loaded);
  const next = nextOnboardingPath(initial);
  if (next !== SOURCE_STEP_PATH) return <Navigate to={next} replace />;
  return <SourceForm initialSources={initial.sources} />;
}

export default function SourceStepPage() {
  return (
    <ProfileSetupLayout
      title="Necto · Dónde nos conociste"
      headingId={HEADING_ID}
      art={<SourceArt />}
      caption="Cada canal cuenta. Así sabemos dónde seguir creciendo contigo."
    >
      <ProfileGate>{(profile) => <SourceStep loaded={profile} />}</ProfileGate>
    </ProfileSetupLayout>
  );
}
