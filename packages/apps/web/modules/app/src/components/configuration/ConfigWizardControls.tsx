import type { Ref } from "react";
import { cn } from "@/utils";

export function ConfigSignOutButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="config-signout" aria-label="Cerrar sesión" title="Cerrar sesión" disabled={disabled} onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Cerrar sesión</span>
    </button>
  );
}

interface WizardStep<Id extends string> {
  id: Id;
  label: string;
  shortLabel: string;
  status?: "complete" | "invalid";
}

interface ConfigStepNavProps<Id extends string> {
  label: string;
  className: string;
  steps: WizardStep<Id>[];
  current: Id;
  disabled?: boolean;
  navRef?: Ref<HTMLElement>;
  onSelect: (id: Id) => void;
}

export function ConfigStepNav<Id extends string>({ label, className, steps, current, disabled, navRef, onSelect }: ConfigStepNavProps<Id>) {
  return (
    <nav className={cn("config-step-nav", className)} ref={navRef} aria-label={label}>
      {steps.map(({ id, label, shortLabel, status }, index) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? "step" : undefined}
          aria-label={`Paso ${index + 1}: ${label}`}
          aria-description={status === "complete" ? "Revisado" : status === "invalid" ? "Por corregir" : undefined}
          className={status ? `is-${status}` : undefined}
          disabled={disabled}
          onClick={() => onSelect(id)}
        >
          <span aria-hidden="true">{status === "invalid" ? "!" : status === "complete" ? "✓" : index + 1}</span>
          <div>
            <strong>{label}</strong>
            <span className="config-nav-short" aria-hidden="true">{shortLabel}</span>
          </div>
        </button>
      ))}
    </nav>
  );
}
