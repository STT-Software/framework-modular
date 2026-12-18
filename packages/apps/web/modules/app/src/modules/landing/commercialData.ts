import { landingModules, type LandingModuleId } from "./previewData";

export const billingOptions = [
  { id: "monthly", label: "Mensual" },
  { id: "annual", label: "Anual" },
] as const;
export type BillingPeriod = (typeof billingOptions)[number]["id"];

export const comparisonFilters = [
  { id: "all", label: "Todo" },
  { id: "modules", label: "Módulos" },
  { id: "features", label: "Funcionalidades" },
] as const;
export type ComparisonFilter = (typeof comparisonFilters)[number]["id"];

const features = [
  { id: "whatsapp", label: "Atención centralizada por WhatsApp" },
  { id: "automation", label: "Automatización e inteligencia artificial" },
  { id: "reports", label: "Reportes y seguimiento" },
  { id: "support", label: "Acompañamiento y soporte" },
] as const;

type ComparisonId = LandingModuleId | (typeof features)[number]["id"];
export type PlanId = "first" | "recommended" | "third";

type Plan = {
  id: PlanId;
  label: string;
  name: string;
  description: string;
  prices: Record<BillingPeriod, string | null>;
  availability: Partial<Record<ComparisonId, boolean>>;
};

// These are consultation paths. Only confirmed commercial terms belong in the price and availability fields.
export const plans: readonly Plan[] = [
  {
    id: "first", label: "Primer paso", name: "Un módulo",
    description: "Empieza por la tarea que más tiempo le quita a tu equipo.",
    prices: { monthly: null, annual: null }, availability: {},
  },
  {
    id: "recommended", label: "Combinación", name: "Varios módulos",
    description: "Explora cómo conectar la atención al cliente con el trabajo de tu equipo.",
    prices: { monthly: null, annual: null }, availability: {},
  },
  {
    id: "third", label: "Configuración flexible", name: "A tu medida",
    description: "Prepara una consulta con las herramientas que te interesa evaluar.",
    prices: { monthly: null, annual: null }, availability: {},
  },
];

const proposalCopy: Record<LandingModuleId, string> = {
  referrals: "Convierte recomendaciones en nuevas oportunidades.",
  scheduling: "Revisa la disponibilidad y los horarios de tu equipo.",
  appointments: "Confirma y organiza cada reserva sin fricción.",
  queues: "Atención ordenada y tiempos de espera visibles.",
  orders: "Recibe, procesa y entrega desde un solo lugar.",
  inventory: "Consulta las existencias de tus productos.",
};

const moduleOrder: LandingModuleId[] = ["referrals", "scheduling", "appointments", "queues", "orders", "inventory"];
export const commercialModules = moduleOrder.flatMap((id) =>
  landingModules.filter((module) => module.id === id).map((module) => ({ ...module, description: proposalCopy[id] })),
);

const comparisonGroups = [
  { id: "modules", rows: commercialModules },
  { id: "features", rows: features },
] as const;

export function getComparisonGroups(filter: ComparisonFilter) {
  return comparisonGroups.filter((group) => filter === "all" || group.id === filter);
}

export const initialPlanSelection = {
  billing: "monthly" as BillingPeriod,
  filter: "all" as ComparisonFilter,
  plan: null,
};

export type CommercialDraft = { subject: string; body: string };

export const commercialEmail = getCommercialEmail(import.meta.env.VITE_NECTO_COMMERCIAL_EMAIL);

export function getCommercialEmail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const email = value.trim();
  return /^[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email) ? email : undefined;
}

export function getCommercialMailto(draft: CommercialDraft, email = commercialEmail) {
  const recipient = email ? encodeURIComponent(email).replace("%40", "@") : "";
  return `mailto:${recipient}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
}

export const demoDraft: CommercialDraft = {
  subject: "Solicitud de demo de Necto",
  body: "Hola, equipo de Necto:\r\n\r\nMe gustaría conocer la plataforma en una demo.\r\n\r\nMi negocio: \r\n¿Qué me gustaría gestionar con Necto? \r\n\r\nGracias.",
};

export function getProposalDraft(moduleIds: readonly LandingModuleId[]): CommercialDraft {
  const modules = commercialModules.filter(({ id }) => moduleIds.includes(id));
  const individual = modules.length === 1;
  return {
    subject: individual ? `Consulta sobre ${modules[0].label} en Necto` : "Solicitud de propuesta para Necto",
    body: [
      "Hola, equipo de Necto:",
      "",
      individual ? "Me gustaría consultar por el siguiente módulo:" : "Me gustaría solicitar una propuesta para estos módulos:",
      ...modules.map(({ label }) => `- ${label}`),
      "",
      "Mi negocio: ",
      "¿Podrían compartir las opciones y condiciones vigentes?",
      "",
      "Gracias.",
    ].join("\r\n"),
  };
}

const proposalStorageKey = "necto.landing.proposal.modules";

export function readProposalModules(): LandingModuleId[] {
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(proposalStorageKey) ?? "[]");
    if (Array.isArray(value)) {
      return landingModules.filter(({ id }) => value.includes(id)).map(({ id }) => id);
    }
  } catch {
    // The configurator still works if session storage is unavailable.
  }
  return [];
}

export function saveProposalModules(moduleIds: LandingModuleId[]) {
  try {
    window.sessionStorage.setItem(proposalStorageKey, JSON.stringify(moduleIds));
  } catch {
    // Keep the current selection in memory when session storage is unavailable.
  }
}

export const landingFaqEntries = [
  {
    question: "¿Puedo empezar con un solo módulo?",
    answer: "Sí. Elige el que resuelva tu prioridad. Si necesitas otro más adelante, consulta cómo añadirlo.",
  },
  {
    question: "¿Cuánto cuesta Necto?",
    answer: "El precio depende de los módulos y la configuración. Prepara una solicitud para conocer el valor y los medios de pago.",
  },
  {
    question: "¿Qué pasa cuando pruebo un módulo?",
    answer: "Usas datos de ejemplo. La prueba no envía mensajes, modifica tu negocio ni añade módulos a tu plan.",
  },
  {
    question: "¿Cómo contrato el servicio?",
    answer: "Envía tu solicitud y revisa la propuesta con el equipo de Necto. En esta página no se realizan cobros.",
  },
] as const;
