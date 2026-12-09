import { observer } from "mobx-react-lite";
import { useEffect, useRef, type FormEvent } from "react";
import { Button } from "@/elements/ui/button";
import { businessSetupStore } from "../stores/businessSetup.store";
import { SETUP_STEPS, type SetupStep } from "../types";
import { CategoryPanel } from "./CategoryPanel";
import { DataPanel } from "./DataPanel";
import { ReviewPanel } from "./ReviewPanel";
import { SchedulePanel } from "./SchedulePanel";

const STEP_META: Record<
  SetupStep,
  {
    number: number;
    label: string;
    eyebrow: string;
    title: string;
    description: string;
    document: string;
    image: string;
  }
> = {
  data: {
    number: 1,
    label: "Datos",
    eyebrow: "PASO 1 DE 4 · CONFIGURACIÓN BASE",
    title: "Datos del negocio",
    description: "Verifica la identidad, el logo y los canales de contacto compartidos por todos tus módulos.",
    document: "Datos del negocio",
    image: "/images/workspace-home/create-business.jpg",
  },
  schedule: {
    number: 2,
    label: "Horarios",
    eyebrow: "PASO 2 DE 4 · CONFIGURACIÓN BASE",
    title: "Horarios de atención",
    description: "Define el horario base del negocio y configura excepciones individuales para cada módulo si las necesitas.",
    document: "Horarios",
    image: "/images/access-entry/role-operator.jpg",
  },
  category: {
    number: 3,
    label: "Categoría",
    eyebrow: "PASO 3 DE 4 · CONFIGURACIÓN BASE",
    title: "Tipo de negocio",
    description: "Confirma la actividad principal de tu negocio y ajusta las sugerencias iniciales para tus módulos.",
    document: "Tipo de negocio",
    image: "/images/workspace-home/configure-modules.jpg",
  },
  review: {
    number: 4,
    label: "Revisión",
    eyebrow: "PASO 4 DE 4 · CONFIGURACIÓN BASE",
    title: "Revisar configuración base",
    description: "Comprueba que la identidad, los horarios y tus módulos estén listos antes de guardar la base.",
    document: "Revisión de la base",
    image: "/images/workspace-home/team-access.jpg",
  },
};

function ArrowLeftIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19 12H5m6 6-6-6 6-6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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

function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AlertCircleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 8v5m0 3.2h.01"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface WizardProps {
  step: SetupStep;
  onGo: (target: SetupStep | "modules") => void;
  onSubmit: () => void;
  onViewModule: (moduleId: string) => void;
  categoryPath: string;
}

/**
 * Centered 4-step editorial setup wizard (`data`, `schedule`, `category`, `review`),
 * aligned with the Necto `BusinessWizard` visual system.
 */
export const Wizard = observer(
  ({ step, onGo, onSubmit, onViewModule, categoryPath }: WizardProps) => {
    const store = businessSetupStore;
    const state = store.state;
    const titleRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
      titleRef.current?.focus({ preventScroll: true });
    }, [step]);

    if (!state) return null;

    const index = SETUP_STEPS.indexOf(step);
    const visited = new Set(state.progress.visitedSteps);
    const meta = STEP_META[step];
    const businessName = store.form.name.trim() || state.profile.name;

    const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      onSubmit();
    };

    return (
      <div className="bs-wizard">
        {/* 1. Calm Top Navigation Bar */}
        <header className="bs-wizard-topbar">
          <button
            type="button"
            className="bs-wizard-back"
            disabled={store.saving}
            onClick={() => onGo("modules")}
          >
            <ArrowLeftIcon size={15} />
            <span>Volver a módulos</span>
          </button>

          <span className="bs-wizard-biz-pill">
            <span className="bs-wizard-biz-dot" aria-hidden="true" />
            <span className="bs-wizard-biz-name">{businessName}</span>
          </span>
        </header>

        {/* 2. Clean 4-Step Segmented Stepper */}
        <nav className="bs-stepper" aria-label="Pasos de configuración base">
          {SETUP_STEPS.map((id, i) => {
            const stepItem = STEP_META[id];
            const isActive = i === index;
            const isComplete = !isActive && (visited.has(id) || state.progress.baseReady) && i < index;
            return (
              <button
                key={id}
                type="button"
                className={`bs-step-btn${isComplete ? " is-complete" : ""}`}
                aria-current={isActive ? "step" : undefined}
                disabled={store.saving}
                onClick={() => onGo(id)}
              >
                <span className="bs-step-badge" aria-hidden="true">
                  {isComplete ? <CheckIcon size={11} /> : stepItem.number}
                </span>
                <span className="bs-step-label">{stepItem.label}</span>
              </button>
            );
          })}
        </nav>

        {/* 3. Compact Editorial Step Context Banner */}
        <section className="bs-step-banner" aria-labelledby="bs-step-heading">
          <div className="bs-step-banner-copy">
            <span className="bs-step-eyebrow">{meta.eyebrow}</span>
            <h1 id="bs-step-heading" ref={titleRef} tabIndex={-1} className="bs-step-title">
              {meta.title}
            </h1>
            <p className="bs-step-desc">{meta.description}</p>
          </div>

          <div className="bs-step-banner-media" aria-hidden="true">
            <img
              key={step}
              src={meta.image}
              alt=""
              className="bs-step-banner-image"
              loading="eager"
              decoding="async"
            />
          </div>
        </section>

        {/* 4. Active Step Form */}
        <form className="bs-wizard-form" onSubmit={handleSubmit} noValidate>
          {store.error && (
            <div className="bs-alert" role="alert">
              <AlertCircleIcon />
              <p>{store.error}</p>
            </div>
          )}

          {step === "data" && (
            <DataPanel categoryPath={categoryPath} onOpenCategory={() => onGo("category")} />
          )}
          {step === "schedule" && <SchedulePanel />}
          {step === "category" && <CategoryPanel />}
          {step === "review" && (
            <ReviewPanel onEdit={(target) => onGo(target)} onViewModule={onViewModule} />
          )}

          {/* 5. Action Footer */}
          <footer className="bs-wizard-footer">
            <Button
              variant="outline"
              type="button"
              className="bs-btn-secondary"
              disabled={store.saving}
              startIcon={index > 0 ? <ArrowLeftIcon size={14} /> : undefined}
              onClick={() => onGo(index === 0 ? "modules" : SETUP_STEPS[index - 1])}
            >
              {index === 0 ? "Cancelar" : "Atrás"}
            </Button>

            <div className="bs-wizard-footer-right">
              <span className="bs-step-indicator">Paso {index + 1} de 4</span>
              <Button
                variant="primary"
                type="submit"
                className="bs-btn-primary"
                loading={store.saving}
                endIcon={index === 3 ? <CheckIcon size={14} /> : <ArrowRightIcon size={14} />}
              >
                {index === 3 ? "Guardar configuración base" : "Siguiente"}
              </Button>
            </div>
          </footer>
        </form>
      </div>
    );
  },
);

export const STEP_TITLES: Record<SetupStep | "modules", string> = {
  modules: "Los módulos de tu negocio",
  data: STEP_META.data.document,
  schedule: STEP_META.schedule.document,
  category: STEP_META.category.document,
  review: STEP_META.review.document,
};
