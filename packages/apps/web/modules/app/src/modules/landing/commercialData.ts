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
  packageDetails: readonly string[];
  prices: Record<BillingPeriod, string | null>;
  availability: Partial<Record<ComparisonId, boolean>>;
};

export const recommendedPlan: PlanId = "recommended";

// These are consultation paths. Only confirmed commercial terms belong in the price and availability fields.
export const plans: readonly Plan[] = [
  {
    id: "first", label: "Primer paso", name: "Un módulo",
    description: "Empieza por la tarea que más tiempo le quita a tu equipo.",
    packageDetails: ["Elige una prioridad", "Describe tu proceso actual", "Consulta la disponibilidad del módulo"],
    prices: { monthly: null, annual: null }, availability: {},
  },
  {
    id: "recommended", label: "Plan destacado", name: "Varios módulos",
    description: "Explora cómo conectar la atención al cliente con el trabajo de tu equipo.",
    packageDetails: ["Combina áreas de trabajo", "Define quién participa", "Consulta las opciones de configuración"],
    prices: { monthly: null, annual: null }, availability: {},
  },
  {
    id: "third", label: "Configuración flexible", name: "A tu medida",
    description: "Prepara una consulta con las herramientas que te interesa evaluar.",
    packageDetails: ["Selecciona los módulos", "Revisa tu solicitud", "Pide una propuesta personalizada"],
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
  plan: recommendedPlan,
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
    question: "¿Cómo puedo contratar Necto?",
    answer: "Selecciona un paquete o configura los módulos que te interesen y solicita una propuesta. El equipo de Necto deberá confirmar el alcance, el precio y las condiciones antes de cualquier contratación. Esta página no procesa compras ni pagos.",
  },
  {
    question: "¿Qué métodos de pago están disponibles?",
    answer: "Los métodos de pago están pendientes de confirmación. El equipo de Necto podrá informarte las opciones vigentes al preparar tu propuesta.",
  },
  {
    question: "¿Cuál es la diferencia entre los planes?",
    answer: "El comparador reúne los módulos y las funcionalidades que puedes consultar. Las inclusiones de cada plan están pendientes de validación.",
  },
  {
    question: "¿Puedo elegir módulos individuales?",
    answer: "Puedes seleccionar un módulo en el configurador y preparar una consulta sobre su disponibilidad, alcance y condiciones.",
  },
  {
    question: "¿Puedo cambiar de paquete más adelante?",
    answer: "Consulta con el equipo de Necto las opciones vigentes y las condiciones que aplicarían a un cambio de paquete.",
  },
  {
    question: "¿Cuáles son las condiciones del servicio?",
    answer: "Puedes consultar los documentos oficiales en el Centro legal. El equipo de Necto confirmará las condiciones comerciales de tu propuesta.",
  },
] as const;
