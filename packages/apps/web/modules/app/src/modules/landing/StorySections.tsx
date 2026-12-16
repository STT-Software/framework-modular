import { useState, type CSSProperties } from "react";
import { ArrowRightIcon, ArrowUpRightIcon, BoltIcon, CheckIcon } from "@heroicons/react/24/outline";
import { initialLandingStep, landingBenefits, landingStepProgress, landingSteps } from "./landingData";
import { useSelectionMotion } from "./useLandingMotion";
import "./story-sections.css";

export function BenefitsSection() {
  return (
    <section className="landing-section landing-benefits" id="beneficios" aria-labelledby="landing-benefits-title" tabIndex={-1}>
      <div className="landing-container landing-benefits-layout">
        <div className="landing-story-heading">
          <p className="landing-story-label">El impacto en tu día a día</p>
          <h2 id="landing-benefits-title">Menos tareas. Más tiempo para <strong>crecer.</strong></h2>
          <p className="landing-story-intro">Tecnología que se siente simple y se traduce en una operación más inteligente.</p>
          <p className="landing-benefits-callout">
            <span><BoltIcon aria-hidden="true" /></span>
            Conecta la atención con la operación
          </p>
        </div>
        <ul className="landing-benefit-grid">
          {landingBenefits.map(({ title, text, icon: Icon, color }) => (
            <li key={title}>
              <span className="landing-benefit-icon" style={{ color }}><Icon aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ProcessSection() {
  const [activeStep, setActiveStep] = useState(initialLandingStep);
  const panelRef = useSelectionMotion<HTMLDivElement>(activeStep);
  const { title, description, icon: Icon, color } = landingSteps[activeStep];
  const currentStep = activeStep + 1;
  const currentStepLabel = `Paso ${currentStep} de ${landingSteps.length}`;

  return (
    <section className="landing-section landing-process" id="como-funciona" aria-labelledby="landing-process-title" tabIndex={-1}>
      <div className="landing-container">
        <div className="landing-process-header">
          <div className="landing-story-heading">
            <p className="landing-story-label">Un inicio sin fricción</p>
            <h2 id="landing-process-title">De la complejidad a una operación <strong>que fluye</strong></h2>
            <p className="landing-story-intro">Necto no se trata de sumar otra herramienta. Se trata de construir una forma más clara de trabajar, paso a paso y alrededor de tu negocio.</p>
          </div>
          <p className="landing-process-aside">Explora el recorrido para entender cómo cada etapa convierte necesidades reales en una experiencia conectada.</p>
        </div>
        <div className="landing-process-grid">
          <ol className="landing-process-steps" aria-label="Pasos para empezar">
            {landingSteps.map((step, index) => {
              const isActive = index === activeStep;

              return (
                <li key={step.title} data-active={isActive}>
                  <button
                    type="button"
                    aria-expanded={isActive}
                    aria-controls={`landing-step-${index}`}
                    aria-labelledby={`landing-step-title-${index}`}
                    aria-describedby={isActive ? `landing-step-${index}` : undefined}
                    onClick={() => setActiveStep(index)}
                  >
                    <span className="landing-step-number" aria-hidden="true">0{index + 1}</span>
                    <span className="landing-step-copy">
                      <span id={`landing-step-title-${index}`}>{step.title}</span>
                      <span className="landing-step-description" id={`landing-step-${index}`} hidden={!isActive}>{step.description}</span>
                    </span>
                    <span className="landing-step-arrow">
                      {isActive ? <ArrowUpRightIcon aria-hidden="true" /> : <ArrowRightIcon aria-hidden="true" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div
            ref={panelRef}
            className="landing-process-panel"
            role="region"
            aria-label="Detalle del paso"
            aria-live="polite"
            style={{ "--landing-process-accent": color } as CSSProperties}
          >
            <div className="landing-process-panel-heading">
              <p>Tu recorrido con Necto</p>
              <span className="landing-step-count sr-only">{currentStepLabel}</span>
              <p className="landing-step-count-value" aria-hidden="true">0{currentStep} / 0{landingSteps.length}</p>
            </div>
            <div className="landing-process-art"><Icon aria-hidden="true" /></div>
            <div className="landing-process-panel-copy" key={activeStep}>
              <p className="landing-process-active">Etapa activa</p>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
            <div
              className="landing-step-progress"
              role="progressbar"
              aria-label="Progreso del recorrido"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={landingStepProgress(activeStep)}
              aria-valuetext={currentStepLabel}
            >
              <span className="landing-step-progress-track" aria-hidden="true">
                <span style={{ transform: `scaleX(${activeStep / (landingSteps.length - 1)})` }} />
              </span>
              {landingSteps.map(({ shortTitle }, index) => (
                <div className="landing-step-progress-stage" key={shortTitle} data-reached={index <= activeStep} aria-hidden="true">
                  <span>{index < activeStep ? <CheckIcon /> : index + 1}</span>
                  <span>{shortTitle}</span>
                </div>
              ))}
            </div>
            <ul className="landing-process-notes">
              {["Proceso flexible", "Acompañamiento humano", "Evolución continua"].map((note) => (
                <li key={note}><CheckIcon aria-hidden="true" />{note}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
