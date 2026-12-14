import type { BusinessActionKind, ClientSummary, SupportCase } from "./internalApi";

export const dashboardPath = "/interno/clientes";
const dayMilliseconds = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" });
const historyFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" });

export const clientStages = {
  pending: { label: "Onboarding pendiente", tone: "amber" },
  onboarding: { label: "Sin primer negocio", tone: "neutral" },
  business: { label: "Negocio creado", tone: "blue" },
  ready: { label: "Módulo listo", tone: "green" },
} as const;

export const businessActionLabels = {
  "contact-email": "Cambiar correo de contacto",
  "business-administrator": "Cambiar administrador",
  "transfer-ownership": "Transferir propiedad",
} satisfies Record<BusinessActionKind, string>;

export const caseTypes = { general: "Consulta general", access: "Acceso a la cuenta" } as const;
export type Tone = "amber" | "neutral" | "blue" | "green" | "purple";

export function clientStage(client: ClientSummary): keyof typeof clientStages {
  if (client.businesses.some(business => business.active && business.baseReady && business.modules.some(module => module.ready))) {
    return "ready";
  }
  if (client.businesses.length > 0) return "business";
  return client.onboardingCompleted ? "onboarding" : "pending";
}

export function daysSince(date: string, now: number) {
  return Math.floor((now - Date.parse(date)) / dayMilliseconds);
}

export function inPeriod(date: string, days: number, now: number) {
  const since = daysSince(date, now);
  return since >= 0 && since < days;
}

export function dateLabel(date: string) {
  return dateFormat.format(new Date(date));
}

export function historyLabel(date: string) {
  return historyFormat.format(new Date(date));
}

export function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function initials(value: string) {
  return value.split(/[._\- ]+/).filter(Boolean).slice(0, 2).map(segment => segment[0]).join("").toUpperCase();
}

export function clientModules(client: ClientSummary) {
  return [...new Map(client.businesses.flatMap(business => business.modules).map(module => [module.id, module])).values()]
    .sort((left, right) => left.name.localeCompare(right.name, "es"));
}

export function followUp(client: ClientSummary) {
  const stage = clientStage(client);
  if (stage === "pending") return "Onboarding pendiente";
  if (stage === "onboarding") return "Sin primer negocio";
  if (stage === "ready") return null;
  const active = client.businesses.filter(business => business.active);
  if (!active.length) return null;
  return active.some(business => business.baseReady) ? "Primer módulo pendiente" : "Configuración base pendiente";
}

export function caseLabel(item: SupportCase) {
  return `NC-${item.id.slice(-8).toUpperCase()}`;
}
