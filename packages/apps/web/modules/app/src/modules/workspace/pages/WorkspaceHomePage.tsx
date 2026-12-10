import { observer } from "mobx-react-lite";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { businessesStore } from "@/modules/businesses";
import { HELP_PATH } from "@/modules/help";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import { PageMeta } from "@/shell/meta";
import { cn } from "@/utils";
import { useWorkspaceDetail } from "../components/WorkspaceDetailContext";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { openSupportWidget } from "../support/supportEvents";
import { buildWorkspaceHomeSummary, extractFirstName } from "../home/workspaceHomeSummary";
import { BUSINESSES_PATH, editBusinessPath, NEW_BUSINESS_PATH } from "../paths";
import {
  appendDictationTranscript,
  composeAssistantMessage,
} from "../support/assistantPanelHelpers";
import { useAssistantVoice } from "../support/useAssistantVoice";

const CARD_IMAGES = {
  createBusiness: "/images/workspace-home/create-business.jpg",
  configureModules: "/images/workspace-home/configure-modules.jpg",
  teamAccess: "/images/workspace-home/team-access.jpg",
  guidesTutorials: "/images/workspace-home/guides-tutorials.jpg",
} as const;

const LAUNCH_STRIP_STORAGE_KEY = "ws_home_launch_hidden";

function readLaunchStripHidden(): boolean {
  try {
    return localStorage.getItem(LAUNCH_STRIP_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function writeLaunchStripHidden(hidden: boolean): void {
  try {
    localStorage.setItem(LAUNCH_STRIP_STORAGE_KEY, hidden ? "true" : "false");
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m9 6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HistoryMiniIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SendArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 19V5m-7 7 7-7 7 7"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="9"
        y="2"
        width="6"
        height="12"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M5 10a7 7 0 0 0 14 0M12 17v4M9 21h6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function VoiceWaveIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PaperclipMiniIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseMiniIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 6 6 18M6 6l12 12"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const WorkspaceHomeContent = observer(() => {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const assistantSectionRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dictationBaseTextRef = useRef("");
  const { openBusinessDetail, isAssistantOpen, setHomeAssistantInView } = useWorkspaceDetail();
  const [assistantQuery, setAssistantQuery] = useState("");
  const [attachedFile, setAttachedFile] = useState<{ name: string } | null>(null);
  const [launchHidden, setLaunchHidden] = useState<boolean>(readLaunchStripHidden);
  const {
    isListening,
    voiceError,
    clearVoiceError,
    startDictation,
    stopDictation,
  } = useAssistantVoice();

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    void businessesStore.loadSwitcher();
  }, []);

  useEffect(() => {
    if (isAssistantOpen) {
      stopDictation();
      clearVoiceError();
    }
  }, [isAssistantOpen, stopDictation, clearVoiceError]);

  // Report whether the inline assistant bar is visible in the viewport so the bottom floating dock
  // only appears after scrolling past it (never rendering two chat inputs at once).
  useEffect(() => {
    if (isAssistantOpen) {
      setHomeAssistantInView(false);
      return;
    }

    const element = assistantSectionRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setHomeAssistantInView(true);
      return () => setHomeAssistantInView(false);
    }

    setHomeAssistantInView(true);
    const observerInstance = new IntersectionObserver(
      ([entry]) => {
        setHomeAssistantInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.15 },
    );
    observerInstance.observe(element);

    return () => {
      observerInstance.disconnect();
      setHomeAssistantInView(false);
    };
  }, [isAssistantOpen, setHomeAssistantInView]);

  const firstName = extractFirstName(superAdminSessionStore.superAdmin?.username);
  const portfolioState = businessesStore.switcherState;
  const isPortfolioLoaded = portfolioState === "ready";
  const summary = buildWorkspaceHomeSummary(
    businessesStore.switcherItems,
    businessesStore.count,
    businessesStore.switcherTotal,
    isPortfolioLoaded,
  );

  const hasQueryText = assistantQuery.trim().length > 0;
  const canSubmitAssistant = hasQueryText || attachedFile !== null;
  const hiddenTabIndex = isAssistantOpen ? -1 : undefined;

  const handleAssistantSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    stopDictation();
    clearVoiceError();
    const composed = composeAssistantMessage(assistantQuery, attachedFile?.name);
    if (composed) {
      openSupportWidget("chat", { question: composed });
      setAssistantQuery("");
      setAttachedFile(null);
      return;
    }
    openSupportWidget("chat");
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setAttachedFile({ name: file.name });
    }
    event.target.value = "";
  };

  const handleToggleDictation = () => {
    if (isListening) {
      stopDictation();
      return;
    }
    clearVoiceError();
    dictationBaseTextRef.current = assistantQuery;
    startDictation((transcript) => {
      setAssistantQuery(appendDictationTranscript(dictationBaseTextRef.current, transcript));
    });
  };

  const handleModulesAction = () => {
    if (summary.modulesDestination.kind === "edit") {
      navigate(editBusinessPath(summary.modulesDestination.businessId));
      return;
    }
    if (summary.modulesDestination.kind === "directory") {
      navigate(BUSINESSES_PATH);
      return;
    }
    navigate(NEW_BUSINESS_PATH);
  };

  const handleTeamAction = () => {
    if (summary.totalBusinesses === 1 && summary.primaryBusiness) {
      openBusinessDetail(summary.primaryBusiness, "team");
      return;
    }
    navigate(workspacePrimaryTarget);
  };

  const handleToggleLaunchStrip = () => {
    setLaunchHidden((prev) => {
      const next = !prev;
      writeLaunchStripHidden(next);
      return next;
    });
  };

  const workspacePrimaryTarget = summary.hasBusinesses ? BUSINESSES_PATH : NEW_BUSINESS_PATH;
  let teamActionLabel = "Gestionar accesos";
  if (isPortfolioLoaded) {
    if (!summary.hasBusinesses) teamActionLabel = "Crear negocio primero";
    else if (summary.totalBusinesses === 1) teamActionLabel = "Ver ficha y accesos";
    else teamActionLabel = "Elegir negocio";
  }

  return (
    <div className="ws-home">
      {/* 1. Centered welcome header */}
      <header className="ws-home-hero">
        <h1 ref={headingRef} tabIndex={-1} className="ws-home-title">
          {firstName
            ? `¡Te damos la bienvenida a Necto, ${firstName}!`
            : "¡Te damos la bienvenida a Necto!"}
        </h1>
        <p className="ws-home-subtitle">
          Configuremos{" "}
          <button
            type="button"
            onClick={() => navigate(workspacePrimaryTarget)}
            disabled={!isPortfolioLoaded}
            className="ws-home-inline-link"
          >
            tu workspace
          </button>
        </p>
      </header>

      {/* 2. Central Necto Assistant Bar (auto-hides when the right-hand Assistant panel is active) */}
      <section
        ref={assistantSectionRef}
        className={cn("ws-home-assistant", isAssistantOpen && "is-hidden")}
        aria-label="Asistente de Necto"
        aria-hidden={isAssistantOpen}
      >
        <form className="ws-home-assistant-card" onSubmit={handleAssistantSubmit}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,.txt,.csv"
            className="ws-sr-only"
            tabIndex={-1}
            onChange={handleFileChange}
            aria-hidden="true"
          />

          {attachedFile && (
            <div className="ws-home-assistant-attachment">
              <span className="ws-home-assistant-attachment-pill">
                <PaperclipMiniIcon />
                <span className="truncate">{attachedFile.name}</span>
                <button
                  type="button"
                  tabIndex={hiddenTabIndex}
                  onClick={() => setAttachedFile(null)}
                  className="ws-home-assistant-attachment-remove"
                  aria-label="Quitar archivo adjunto"
                  title="Quitar archivo adjunto"
                >
                  <CloseMiniIcon />
                </button>
              </span>
            </div>
          )}

          <input
            type="text"
            tabIndex={hiddenTabIndex}
            value={assistantQuery}
            onChange={(event) => setAssistantQuery(event.target.value)}
            placeholder="Pregúntale al asistente de Necto cómo empezar…"
            aria-label="Pregúntale al asistente de Necto cómo empezar"
            className="ws-home-assistant-input"
          />

          <div className="ws-home-assistant-toolbar">
            <div className="ws-home-assistant-brand">
              <span className="ws-home-assistant-mark" aria-hidden="true">
                <NectoLogo variant="mark" width={14} height={14} />
              </span>
              <span>Asistente Necto</span>
            </div>

            <div className="ws-home-assistant-actions">
              <button
                type="button"
                tabIndex={hiddenTabIndex}
                onClick={() => openSupportWidget("chat", { view: "history" })}
                className="ws-home-assistant-chip"
              >
                <HistoryMiniIcon />
                <span>Recientes</span>
              </button>

              <span className="ws-home-assistant-divider" aria-hidden="true" />

              <button
                type="button"
                tabIndex={hiddenTabIndex}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Adjuntar archivo"
                title="Adjuntar archivo"
                className="ws-home-assistant-icon-btn"
              >
                <PlusIcon />
              </button>

              <button
                type="button"
                tabIndex={hiddenTabIndex}
                onClick={handleToggleDictation}
                aria-label={isListening ? "Detener dictado" : "Dictar por voz"}
                title={isListening ? "Detener dictado" : "Dictar por voz"}
                aria-pressed={isListening}
                className={cn(
                  "ws-home-assistant-icon-btn",
                  isListening && "ws-voice-listening",
                )}
              >
                <MicIcon />
              </button>

              {canSubmitAssistant ? (
                <button
                  type="submit"
                  tabIndex={hiddenTabIndex}
                  aria-label="Enviar pregunta al asistente Necto"
                  title="Enviar pregunta"
                  className="ws-home-assistant-submit is-ready"
                >
                  <SendArrowIcon />
                </button>
              ) : (
                <button
                  type="button"
                  tabIndex={hiddenTabIndex}
                  onClick={() => openSupportWidget("chat", { view: "chat", action: "voice" })}
                  aria-label="Modo voz"
                  title="Conversación por voz"
                  className="ws-home-assistant-submit"
                >
                  <VoiceWaveIcon />
                </button>
              )}
            </div>
          </div>

          {voiceError && (
            <div className="ws-home-assistant-voice-error" role="alert">
              <span>{voiceError}</span>
              <button
                type="button"
                tabIndex={hiddenTabIndex}
                onClick={clearVoiceError}
                className="ws-home-assistant-attachment-remove"
                aria-label="Cerrar aviso de voz"
                title="Cerrar aviso"
              >
                <CloseMiniIcon />
              </button>
            </div>
          )}
        </form>
      </section>

      {/* 3. Setup cards grid (2x2) */}
      <section className="ws-home-section" aria-labelledby="ws-home-setup-heading">
        <div className="ws-home-section-head">
          <h2 id="ws-home-setup-heading">Empieza a configurar tu workspace</h2>
        </div>

        {portfolioState === "error" && (
          <div className="bs-error-banner ws-directory-inline-error" role="alert">
            <span>{businessesStore.switcherError}</span>
            <Button variant="outline" className="ws-secondary" onClick={() => void businessesStore.loadSwitcher(true)}>
              Reintentar
            </Button>
          </div>
        )}

        <div className="ws-home-grid">
          {/* Card 1: Create first or additional business */}
          <article className="ws-home-card">
            <div className="ws-home-card-media">
              <img
                src={CARD_IMAGES.createBusiness}
                alt=""
                aria-hidden="true"
                className="ws-home-card-image"
                loading="eager"
                decoding="async"
              />
            </div>
            <div className="ws-home-card-body">
              <h3>{!isPortfolioLoaded ? "Crea un negocio" : summary.hasBusinesses ? "Agrega un nuevo negocio" : "Crea tu primer negocio"}</h3>
              <p>
                Registra los datos generales, categoría y zona horaria para habilitar el espacio de tu negocio.
              </p>
              <div className="ws-home-card-footer">
                <Button
                  variant="outline"
                  className="ws-home-card-cta"
                  onClick={() => navigate(NEW_BUSINESS_PATH)}
                >
                  Crear negocio
                </Button>
              </div>
            </div>
          </article>

          {/* Card 2: Configure operational modules */}
          <article className="ws-home-card">
            <div className="ws-home-card-media">
              <img
                src={CARD_IMAGES.configureModules}
                alt=""
                aria-hidden="true"
                className="ws-home-card-image"
                loading="eager"
                decoding="async"
              />
            </div>
            <div className="ws-home-card-body">
              <h3>Configura tus módulos</h3>
              <p>
                Activa Pedidos, Turnos, Reservas, Inventario y más según la operación diaria de tu negocio.
              </p>
              <div className="ws-home-card-footer">
                <Button variant="outline" className="ws-home-card-cta" disabled={!isPortfolioLoaded} onClick={handleModulesAction}>
                  Gestionar módulos
                </Button>
              </div>
            </div>
          </article>

          {/* Card 3: Team and OTP access */}
          <article className="ws-home-card">
            <div className="ws-home-card-media">
              <img
                src={CARD_IMAGES.teamAccess}
                alt=""
                aria-hidden="true"
                className="ws-home-card-image"
                loading="eager"
                decoding="async"
              />
            </div>
            <div className="ws-home-card-body">
              <h3>Equipo y accesos OTP</h3>
              <p>
                Asigna al jefe del negocio, consulta el estado de su invitación o genera un código temporal.
              </p>
              <div className="ws-home-card-footer">
                <Button variant="outline" className="ws-home-card-cta" disabled={!isPortfolioLoaded} onClick={handleTeamAction}>
                  {teamActionLabel}
                </Button>
              </div>
            </div>
          </article>

          {/* Card 4: Necto guides and tutorials */}
          <article className="ws-home-card">
            <div className="ws-home-card-media">
              <img
                src={CARD_IMAGES.guidesTutorials}
                alt=""
                aria-hidden="true"
                className="ws-home-card-image"
                loading="eager"
                decoding="async"
              />
            </div>
            <div className="ws-home-card-body">
              <h3>Guías y tutoriales de Necto</h3>
              <p>
                Recorre paso a paso los flujos operativos, perfiles de acceso y recomendaciones para tu equipo.
              </p>
              <div className="ws-home-card-footer">
                <Button
                  variant="outline"
                  className="ws-home-card-cta"
                  onClick={() => navigate(`${HELP_PATH}#guias`)}
                >
                  Explorar guías
                </Button>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* 4. Collapsible readiness strip */}
      <section className="ws-home-launch" aria-labelledby="ws-home-launch-heading">
        <div className="ws-home-launch-head">
          <h2 id="ws-home-launch-heading">{isPortfolioLoaded ? "Todo listo para operar en Necto" : "Estado de tus negocios"}</h2>
          <button
            type="button"
            onClick={handleToggleLaunchStrip}
            aria-expanded={!launchHidden}
            className="ws-home-launch-toggle"
          >
            {launchHidden ? "Mostrar" : "Ocultar"}
          </button>
        </div>

        {!launchHidden && (portfolioState === "idle" || portfolioState === "loading") && (
          <SkeletonGroup className="sk-stack py-4" label="Cargando el estado de tus negocios">
            <Skeleton width="42%" height={16} />
            <Skeleton width="72%" />
          </SkeletonGroup>
        )}
        {!launchHidden && portfolioState === "error" && (
          <p>El estado de tus negocios no está disponible.</p>
        )}
        {!launchHidden && isPortfolioLoaded && (
          <button
            type="button"
            onClick={() => navigate(workspacePrimaryTarget)}
            className="ws-home-launch-card"
          >
            <div className="ws-home-launch-left">
              <span
                aria-hidden="true"
                className={cn(
                  "ws-home-launch-dot",
                  summary.readiness.tone === "active" ? "is-active" : "is-pending",
                )}
              />
              <div className="ws-home-launch-copy">
                <strong>{summary.readiness.title}</strong>
                <span>{summary.readiness.subtitle}</span>
              </div>
            </div>

            <div className="ws-home-launch-right">
              {summary.hasBusinesses ? (
                <span className="ws-home-launch-pill">{summary.headerStatusLabel}</span>
              ) : (
                <span className="ws-home-launch-mark" aria-hidden="true">
                  <NectoLogo variant="mark" width={16} height={16} />
                </span>
              )}
              <span className="ws-home-launch-chevron" aria-hidden="true">
                <ChevronRightIcon />
              </span>
            </div>
          </button>
        )}
      </section>
    </div>
  );
});

/**
 * Workspace Home screen (`/workspace`): centered Necto welcome hub with an inline assistant bar,
 * four actionable setup cards backed by live `businessesStore` data, and a collapsible readiness strip.
 */
export default function WorkspaceHomePage() {
  return (
    <WorkspaceLayout section="Inicio" className="ws-enter">
      <PageMeta title="Necto · Inicio del workspace" />
      <WorkspaceHomeContent />
    </WorkspaceLayout>
  );
}
