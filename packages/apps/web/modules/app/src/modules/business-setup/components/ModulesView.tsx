import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { observer } from "mobx-react-lite";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { WorkspaceScene } from "@/brand/WorkspaceScenes";
import { WorkspaceAnnouncementBanner } from "@/components/configuration/WorkspaceAnnouncementBanner";
import { Button } from "@/elements/ui/button";
import { initialsOf } from "../initials";
import { isConfigurableModule } from "../moduleNavigation";
import { businessSetupStore } from "../stores/businessSetup.store";
import { ModuleIcon } from "./ModuleIcon";

interface ModulesViewProps {
  dashboardReady: boolean;
  onStart: () => void;
  onConfigure: (moduleId: string) => void;
  onOpenOperation: (moduleId?: string) => void;
}

function ArrowRightIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckMiniIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8.2 6.5 11.2 12.5 4.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockMiniIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 7.5V12l3 2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m9 6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Business Setup Home (`/business/setup/:businessId`):
 * Editorial business hero card with studio photography, tactile 2-column grid of assigned
 * modules with direct configuration/operation links, and collapsible Necto announcements.
 */
export const ModulesView = observer(
  ({ dashboardReady, onStart, onConfigure, onOpenOperation }: ModulesViewProps) => {
    const { state, saving, logoUrl } = businessSetupStore;
    const headingRef = useRef<HTMLHeadingElement>(null);
    const whatsAppTitleId = useId();
    const [params, setParams] = useSearchParams();
    const showWhatsApp = params.get("integration") === "whatsapp";
    const toggleWhatsApp = (open: boolean) => {
      const next = new URLSearchParams(params);
      if (open) next.set("integration", "whatsapp");
      else next.delete("integration");
      setParams(next, { replace: true });
    };
    const newsRegionId = useId();
    const [newsOpen, setNewsOpen] = useState(false);

    useEffect(() => {
      headingRef.current?.focus({ preventScroll: true });
    }, [state?.business.id]);

    const orderedModules = useMemo(() => {
      if (!state) return [];
      const configurable = state.modules.filter((mod) => isConfigurableModule(mod.id));
      const assigned = state.modules.filter((mod) => !isConfigurableModule(mod.id));
      return [...configurable, ...assigned];
    }, [state]);

    if (!state) return null;

    const { profile, progress } = state;
    const baseReady = progress.baseReady;
    const started =
      progress.visitedSteps.length > 0 ||
      (progress.currentStep !== null && progress.currentStep !== "data");

    const heroDescription = baseReady
      ? "La configuración base de tu negocio está lista. Administra tus módulos activos o actualiza sus ajustes cuando lo necesites."
      : started
        ? "Tu avance quedó guardado. Retoma la configuración base para dejar preparados tus módulos operativos."
        : "Completa los datos, horarios y categoría de tu negocio para preparar su operación diaria.";

    const primaryCtaLabel = baseReady
      ? "Editar configuración base"
      : "Continuar configuración base";

    const totalCount = orderedModules.length;

    return (
      <div className="bs-home" aria-label={`Espacio de trabajo de ${profile.name}`}>
        {/* 1. Editorial Business Hero Card */}
        <header className="bs-hero">
          <div className="bs-hero-copy">
            <div className="bs-hero-meta">
              <div className="bs-hero-avatar" aria-hidden={!logoUrl}>
                {logoUrl ? (
                  <img src={logoUrl} alt={`Logo de ${profile.name}`} />
                ) : (
                  <span>{initialsOf(profile.name)}</span>
                )}
              </div>

              <span className={`bs-status-pill ${baseReady ? "is-ready" : "is-pending"}`}>
                <span className="bs-status-indicator" aria-hidden="true">
                  {baseReady ? <CheckMiniIcon /> : <span className="bs-status-dot" />}
                </span>
                <span>
                  {baseReady ? "Configuración base lista" : "Configuración base pendiente"}
                </span>
              </span>
            </div>

            <div className="bs-hero-text">
              <h1 id="setup-home-name" ref={headingRef} tabIndex={-1} className="bs-hero-title">
                {profile.name}
              </h1>
              <p className="bs-hero-desc">{heroDescription}</p>
            </div>

            <div className="bs-hero-actions">
              <Button
                variant="primary"
                className="bs-btn-primary"
                disabled={saving}
                endIcon={<ArrowRightIcon />}
                onClick={onStart}
              >
                {primaryCtaLabel}
              </Button>

              <Button
                variant="outline"
                className="bs-btn-secondary"
                disabled={saving}
                startIcon={<img className="dark:invert" src="/images/support/whatsapp.png" width="18" height="18" alt="" />}
                onClick={() => toggleWhatsApp(true)}
              >
                Preparar WhatsApp
              </Button>

              {dashboardReady && (
                <Button
                  variant="outline"
                  className="bs-btn-secondary"
                  disabled={saving}
                  endIcon={<ArrowRightIcon />}
                  onClick={() => onOpenOperation()}
                >
                  Ir al dashboard
                </Button>
              )}
            </div>
          </div>

          <div className="bs-hero-media" aria-hidden="true">
            <WorkspaceScene scene="configure-modules" />
          </div>
        </header>

        <ConfigModal
          open={showWhatsApp}
          onClose={() => toggleWhatsApp(false)}
          labelledBy={whatsAppTitleId}
          className="bs-saved-dialog"
        >
          <div className="bs-saved-inner">
            <img className="dark:invert" src="/images/support/whatsapp.png" width="42" height="42" alt="" />
            <h2 className="bs-saved-title" id={whatsAppTitleId}>Preparar WhatsApp</h2>
            <p className="bs-saved-desc">
              La conexión con Meta aún no está habilitada. Puedes seguir configurando el negocio sin vincular una línea.
            </p>
            <ul className="bs-whatsapp-requirements">
              <li>Revisa que tengas acceso al portafolio de tu empresa en Meta.</li>
              <li>Identifica la línea comercial que usarás para atender a tus clientes.</li>
              <li>Tu teléfono personal y los números de tus clientes se mantienen separados de esa línea.</li>
            </ul>
            <a
              href="https://business.facebook.com/latest/whatsapp_manager/phone-numbers/"
              target="_blank"
              rel="noopener noreferrer"
              className="bs-setup-state-link"
            >
              Revisar números en Meta <ArrowTopRightOnSquareIcon className="ml-2 size-4 shrink-0" aria-hidden="true" />
              <span className="bs-sr-only"> (nueva pestaña)</span>
            </a>
            <Button variant="outline" className="bs-btn-secondary bs-saved-cta" onClick={() => toggleWhatsApp(false)}>
              Volver al negocio
            </Button>
          </div>
        </ConfigModal>

        {/* 2. Assigned Modules Directory */}
        <section className="bs-modules-section" aria-labelledby="bs-modules-heading">
          <div className="bs-section-header">
            <h2 id="bs-modules-heading" className="bs-section-title">
              Módulos asignados
            </h2>
            <span className="bs-count-pill">
              {totalCount} {totalCount === 1 ? "módulo" : "módulos"}
            </span>
          </div>

          {totalCount > 0 ? (
            <ul className="bs-modules-grid" data-single={totalCount === 1 || undefined}>
              {orderedModules.map((mod) => {
                const configurable = isConfigurableModule(mod.id);
                const ready = mod.settings.status === "ready";
                const statusKind = ready ? "ready" : configurable ? "pending" : "active";
                const statusLabel = ready ? "Listo" : configurable ? "Por configurar" : "Activo";
                const scheduleLabel =
                  mod.schedule.mode === "custom" ? "Horario propio" : "Horario del negocio";

                return (
                  <li key={mod.id} className="bs-module-card">
                    <div className="bs-module-top">
                      <ModuleIcon id={mod.id} />

                      <span className={`bs-status-pill is-${statusKind}`}>
                        <span className="bs-status-indicator" aria-hidden="true">
                          {ready ? <CheckMiniIcon /> : <span className="bs-status-dot" />}
                        </span>
                        <span>{statusLabel}</span>
                      </span>
                    </div>

                    <div className="bs-module-body">
                      <h3 className="bs-module-name">{mod.name}</h3>
                      <p className="bs-module-desc">{mod.description}</p>
                      {mod.settings.summary?.draftCount ? (
                        <p className="bs-module-desc">Borrador sin publicar</p>
                      ) : null}
                      <span className="bs-schedule-badge">
                        <ClockMiniIcon />
                        <span>{scheduleLabel}</span>
                      </span>
                    </div>

                    <div className="bs-module-footer">
                      {configurable && ready ? (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            className="bs-btn-primary bs-btn-sm"
                            disabled={saving}
                            endIcon={<ArrowRightIcon size={14} />}
                            onClick={() => onOpenOperation(mod.id)}
                          >
                            Abrir operación
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="bs-btn-secondary bs-btn-sm"
                            disabled={saving}
                            onClick={() => onConfigure(mod.id)}
                          >
                            Revisar configuración
                          </Button>
                        </>
                      ) : configurable ? (
                        <Button
                          variant="primary"
                          size="sm"
                          className="bs-btn-primary bs-btn-sm"
                          disabled={saving}
                          endIcon={<ArrowRightIcon size={14} />}
                          onClick={() => onConfigure(mod.id)}
                        >
                          Configurar
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="bs-btn-secondary bs-btn-sm"
                          disabled={saving}
                          onClick={() => onConfigure(mod.id)}
                        >
                          Revisar configuración
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="bs-empty-card">
              <h3>Aún no hay módulos asignados</h3>
              <p>
                Puedes preparar los datos, horarios y categoría de tu negocio. El dueño del
                workspace podrá habilitar sus módulos desde su panel.
              </p>
            </div>
          )}
        </section>

        {/* 3. Collapsible Necto Announcements */}
        <section className="bs-news" aria-label="Novedades de NECTO">
          <button
            type="button"
            className="bs-news-trigger"
            aria-expanded={newsOpen}
            aria-controls={newsRegionId}
            data-open={newsOpen || undefined}
            onClick={() => setNewsOpen((prev) => !prev)}
          >
            <span className="bs-news-caret" aria-hidden="true">
              <ChevronRightIcon />
            </span>
            <span>Novedades de NECTO</span>
          </button>

          <div
            id={newsRegionId}
            className="bs-news-drawer"
            data-open={newsOpen || undefined}
            aria-hidden={!newsOpen}
          >
            <div className="bs-news-drawer-inner">
              {newsOpen ? <WorkspaceAnnouncementBanner /> : null}
            </div>
          </div>
        </section>
      </div>
    );
  },
);
