import "../styles/onboarding.css";
import { observer } from "mobx-react-lite";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import { preloadWorkspacePage } from "@/modules/workspace";
import { PageMeta } from "@/shell/meta";
import { OnboardingHeader } from "../components/OnboardingHeader";
import { StoryProgress } from "../components/StoryProgress";
import { WorkspaceLoader } from "../components/WorkspaceLoader";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useWelcomeSequence } from "../hooks/useWelcomeSequence";
import { hasSeenIntro, markIntroSeen } from "../introSeen";
import { SEQUENCE } from "../sequence";
import { nextOnboardingPath, resolveWelcomeMode } from "../flow";
import { SOURCE_STEP_PATH } from "../paths";
import { onboardingProfileStore } from "../stores/onboardingProfile.store";
import { preloadSourceStepPage } from "./loaders";

/** Reuse a recent profile when the workspace loader follows the initial request. */
const LOADER_PROFILE_MAX_AGE_MS = 10_000;

/** The intro is only for new accounts: its scenes are downloaded only when `mode === "intro"` renders them. */
const LaunchSequence = lazy(() => import("../scenes/LaunchSequence").then((m) => ({ default: m.LaunchSequence })));

const OnboardingPage = observer(function OnboardingPage() {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const accountId = superAdminSessionStore.superAdmin?.id ?? "anon";
  // Se decide una sola vez por visita: marcar la intro como vista al empezarla no debe cambiar lo que se muestra.
  // Si este navegador ya sabe que la vio, se va directo a la pantalla de carga sin esperar al servicio.
  const [decision, setDecision] = useState<"loader" | "intro" | null>(() => (hasSeenIntro(accountId) ? "loader" : null));

  // The loader also handles failed lookups. The profile gate offers a retry on the question page.
  useEffect(() => {
    let active = true;
    void resolveWelcomeMode(() => onboardingProfileStore.ensureLoaded({ maxAgeMs: 0 })).then((mode) => {
      if (!active) return;
      if (mode === "loader" && onboardingProfileStore.currentProfile) markIntroSeen(accountId);
      setDecision((current) => current ?? mode);
    });
    return () => {
      active = false;
    };
  }, [accountId]);

  const mode: "loader" | "pending" | "intro" = decision ?? "pending";
  const { index, finished } = useWelcomeSequence(mode === "intro" && !reducedMotion);

  // Starting the intro counts as viewed even when the user reloads or prefers reduced motion.
  const marked = useRef(false);
  useEffect(() => {
    if (mode !== "intro") return;
    if (!marked.current) {
      marked.current = true;
      markIntroSeen(accountId);
      preloadSourceStepPage();
      void onboardingProfileStore.markIntroSeen();
    }
    if (reducedMotion || finished) {
      const profile = onboardingProfileStore.currentProfile;
      navigate(profile ? nextOnboardingPath(profile) : SOURCE_STEP_PATH, { replace: true });
    }
  }, [mode, reducedMotion, finished, accountId, navigate]);

  const playing = mode === "intro" && !reducedMotion && !finished;

  return (
    <main className="ob" data-scene={playing ? SEQUENCE[index].id : "done"} aria-label="Bienvenida a Necto">
      <PageMeta title="Necto · Tu primera conexión" />
      <OnboardingHeader />
      <div className="ob-stage">
        {playing ? (
          <Suspense fallback={null}>
            <LaunchSequence sceneIndex={index} />
          </Suspense>
        ) : null}
      </div>
      {playing ? (
        <footer className="ob-footer">
          <StoryProgress index={index} />
        </footer>
      ) : null}
      {mode === "loader" ? (
        <WorkspaceLoader
          // Reutiliza la consulta de la página (en vuelo o recién llegada): el perfil no se pide dos veces.
          load={() => Promise.all([onboardingProfileStore.ensureLoaded({ maxAgeMs: LOADER_PROFILE_MAX_AGE_MS }), preloadWorkspacePage()])}
          onCovered={() => undefined}
          onDone={() => {
            const profile = onboardingProfileStore.currentProfile;
            navigate(profile ? nextOnboardingPath(profile) : SOURCE_STEP_PATH, { replace: true });
          }}
        />
      ) : null}
      <p className="ob-sr-only" role="status" aria-live="polite">
        {playing ? SEQUENCE[index].announce : ""}
      </p>
    </main>
  );
});

export default OnboardingPage;
