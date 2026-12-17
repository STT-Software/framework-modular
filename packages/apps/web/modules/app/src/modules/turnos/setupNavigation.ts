import { TURNOS_STEPS, type TurnosStep } from "./types";

export function turnosSetupPath(businessId: string, step?: TurnosStep): string {
  return `/business/turnos/${businessId}${step ? `/${step}` : ""}`;
}

export function resolveSetupStep(requested: string | undefined, saved: TurnosStep | null | undefined): TurnosStep {
  return TURNOS_STEPS.find(step => step === requested) ?? TURNOS_STEPS.find(step => step === saved) ?? "profile";
}
