import type { Opportunity, PipelineStageId } from "./opportunityTypes";
export type { PipelineStageId } from "./opportunityTypes";
import type { OrdersProfileId, PaymentMethodId } from "../../types";
import type { CatalogProduct } from "./catalogDomain";
import {
  formatCOP,
  STAGE_LABELS,
  type Order,
} from "./order";
import { getProfilePreset } from "./profilePresets";

// ---------------------------------------------------------------------------
// Core conversations domain types
// ---------------------------------------------------------------------------

export const CHANNEL_LABELS = {
  whatsapp: "WhatsApp",
  messenger: "Facebook Messenger",
  instagram: "Instagram",
} as const;

export type ConversationChannel = keyof typeof CHANNEL_LABELS;

export function isConversationChannel(channel: unknown): channel is ConversationChannel {
  return typeof channel === "string" && Object.hasOwn(CHANNEL_LABELS, channel);
}

export type ConversationStatus = "open" | "waiting" | "attended" | "closed";

export type AttentionMode = "bot" | "human";

export type MessageAuthor = "customer" | "agent" | "bot";

export type ConversationIntention =
  | "inquire"
  | "buy"
  | "track_order"
  | "claim";

export type InboxFilter =
  | "all"
  | "needs_attention"
  | "mine"
  | "unassigned"
  | "ai_active"
  | "unread"
  | "closed";

export type DateFilter = "all" | "today" | "yesterday" | "7d" | "30d" | "month";

export type CrmStageId =
  | "new"
  | "in_conversation"
  | "interested"
  | "customer"
  | "lost";

export type ConversationViewTab =
  | "chats"
  | "pipeline"
  | "config";

export type ConversationEventKind =
  | "handoff_requested"
  | "taken"
  | "returned_to_bot"
  | "closed"
  | "reopened"
  | "order_linked";

export type OrderNotificationEventType =
  | "advanced"
  | "confirmed"
  | "preparing"
  | "ready"
  | "in_transit"
  | "delivered"
  | "cancelled"
  | "paid"
  | "delivery_incident";

export type AnalyticsPeriod = "today" | "week" | "month";

export interface MessageTraceability {
  flow: string;
  moduleTag: string;
  suggestedAction: string;
  confidence: number;
  orderId?: string;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  author: MessageAuthor;
  authorName?: string;
  text: string;
  createdAt: string;
  isInternalNote?: boolean;
  wamid?: string;
  read?: boolean;
  orderId?: string;
  traceability?: MessageTraceability;
}

export interface ConversationEvent {
  id: string;
  conversationId: string;
  kind: ConversationEventKind;
  text: string;
  createdAt: string;
}

export type TimelineItem =
  | ({ kind: "message" } & ConversationMessage)
  | ({
      kind: "event";
      eventKind: ConversationEventKind;
    } & Omit<ConversationEvent, "kind">);

export interface ConversationContact {
  name: string;
  phone: string;
  lid?: string;
  avatarColor: string;
  address?: string;
  notes?: string;
}

export interface Conversation {
  opportunities?: Opportunity[];
  businessId: string;
  version: number;
  updatedAt: string;
  pipelineOverride: PipelineOverrideEntry | null;
  crmStageOverride: CrmStageId | null;
  id: string;
  channel: ConversationChannel;
  contact: ConversationContact;
  status: ConversationStatus;
  attentionMode: AttentionMode;
  assignedOperatorId: string | null;
  assignedOperatorName: string | null;
  needsAttention: boolean;
  aiActive: boolean;
  unreadCount: number;
  starred: boolean;
  lastActivityAt: string;
  createdAt: string;
  messages: ConversationMessage[];
  events: ConversationEvent[];
}

export interface QuickTemplate {
  id: string;
  key: "menu" | "location" | "payment" | "tracking";
  label: string;
  text: string;
}

export interface ChannelFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface OpenRouterModelOption {
  id: string;
  label: string;
  provider: string;
  recommended?: boolean;
}

export interface ChannelConfigState {
  modelName: string;
  temperature: number;
  maxTokens: number;
  assistantName: string;
  personality: "friendly" | "professional" | "concise";
  treatment: "tu" | "usted";
  responseStyle: "guided" | "direct";
  useEmojis: boolean;
  autoEscalateClaims: boolean;
  instructions: string;
  welcomeMessage: string;
  handoffRules: string;
  guardrails: string;
  faqs: ChannelFaqItem[];
  autoQuoteServices: boolean;
  servicesNote: string;
  businessHoursEnabled: boolean;
  openTime: string;
  closeTime: string;
  workDays: string[];
  outOfHoursMessage: string;
  masterAutoReply: boolean;
  whatsappConnected: boolean;
  whatsappNumber: string;
  knowledgeNotes: string;
  templates: QuickTemplate[];
}

export interface PipelineStageMeta {
  id: PipelineStageId;
  label: string;
  description: string;
  color: string;
  progress: number;
}

export interface CrmStageMeta {
  id: CrmStageId;
  label: string;
  description: string;
  color: string;
  step: number;
}

export interface PipelineOverrideEntry {
  stage: PipelineStageId;
  autoSnapshot: PipelineStageId;
}

export interface BotReplyResult {
  text: string;
  traceability: MessageTraceability;
  requestHuman?: boolean;
}

export interface ConversationAnalyticsSummary {
  period: AnalyticsPeriod;
  total: number;
  botResolvedCount: number;
  botResolutionRate: number;
  avgResponseMinutes: number;
  orderConversionCount: number;
  orderConversionRate: number;
  sentiment: {
    positive: number;
    neutral: number;
    negative: number;
  };
  intents: Record<ConversationIntention, number>;
}

// ---------------------------------------------------------------------------
// Constants & catalogs
// ---------------------------------------------------------------------------

export const STATUS_META: Record<
  ConversationStatus,
  { label: string; tone: "blue" | "amber" | "green" | "gray" }
> = {
  open: { label: "Abierto", tone: "blue" },
  waiting: { label: "Esperando asesor", tone: "amber" },
  attended: { label: "En atención", tone: "green" },
  closed: { label: "Cerrado", tone: "gray" },
};

export const INTENTION_META: Record<
  ConversationIntention,
  { label: string; tone: "gray" | "green" | "blue" | "amber" }
> = {
  inquire: { label: "Consulta", tone: "gray" },
  buy: { label: "Compra", tone: "green" },
  track_order: { label: "Seguimiento", tone: "blue" },
  claim: { label: "Reclamo", tone: "amber" },
};

export const PIPELINE_STAGES: PipelineStageMeta[] = [
  {
    id: "initial_contact",
    label: "Contacto Inicial",
    description: "Primer mensaje o consulta exploratoria del cliente.",
    color: "#64748B",
    progress: 20,
  },
  {
    id: "offer_sent",
    label: "Oferta Enviada",
    description: "Catálogo, precios o recomendación compartida con el cliente.",
    color: "#3B82F6",
    progress: 40,
  },
  {
    id: "follow_up",
    label: "Seguimiento",
    description: "Conversación activa con acompañamiento comercial o logístico.",
    color: "#8B5CF6",
    progress: 60,
  },
  {
    id: "closing",
    label: "En Cierre",
    description: "Confirmación de pedido, dirección o cierre de venta en curso.",
    color: "#F59E0B",
    progress: 80,
  },
  {
    id: "payment_validation",
    label: "Validación de pago",
    description: "Verificación de transferencia, comprobante o cobro contra entrega.",
    color: "#10B981",
    progress: 95,
  },
];

export const OPENROUTER_MODELS: ReadonlyArray<OpenRouterModelOption> = [
  {
    id: "google/gemini-2.0-flash-001",
    label: "Gemini 2.0 Flash",
    provider: "Google",
    recommended: true,
  },
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o Mini",
    provider: "OpenAI",
  },
  {
    id: "anthropic/claude-3.5-haiku",
    label: "Claude 3.5 Haiku",
    provider: "Anthropic",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B Instruct",
    provider: "Meta",
  },
];

export const CRM_STAGES: ReadonlyArray<CrmStageMeta> = [
  {
    id: "new",
    label: "Nuevo",
    description: "Contacto recién llegado sin respuesta comercial todavía.",
    color: "#64748B",
    step: 1,
  },
  {
    id: "in_conversation",
    label: "En conversación",
    description: "Intercambio activo de mensajes con el bot o un asesor.",
    color: "#3B82F6",
    step: 2,
  },
  {
    id: "interested",
    label: "Interesado",
    description: "Consultó precios, disponibilidad o manifestó intención de compra.",
    color: "#8B5CF6",
    step: 3,
  },
  {
    id: "customer",
    label: "Cliente",
    description: "Cuenta con al menos un pedido activo o entregado.",
    color: "#10B981",
    step: 4,
  },
  {
    id: "lost",
    label: "Perdido",
    description: "Conversación cerrada sin compra o con pedidos cancelados.",
    color: "#EF4444",
    step: 5,
  },
];

export const DEFAULT_CHANNEL_CONFIG: ChannelConfigState = {
  modelName: "google/gemini-2.0-flash-001",
  temperature: 0.4,
  maxTokens: 1024,
  assistantName: "Asistente Necto",
  personality: "friendly",
  treatment: "tu",
  responseStyle: "guided",
  useEmojis: true,
  autoEscalateClaims: true,
  instructions:
    "Atiende en español colombiano cordial y claro. Comparte precios exactos del catálogo, confirma dirección y medio de pago antes de cerrar un pedido, y escala a un asesor humano ante reclamos, cancelaciones o solicitudes especiales.",
  welcomeMessage:
    "¡Hola! Soy el Asistente Necto. Puedo compartirte nuestro catálogo, tomar tu pedido o ayudarte con el seguimiento de tu envío. ¿En qué te ayudo hoy?",
  handoffRules:
    "Escalar inmediatamente a un asesor humano ante reclamos, solicitud de reembolso, facturación electrónica especial o cuando el cliente pida hablar con una persona.",
  guardrails:
    "No inventar precios ni tiempos de entrega fuera de la política del negocio. Confirmar siempre ciudad, dirección y medio de pago antes de cerrar un pedido.",
  faqs: [
    {
      id: "faq-envios",
      question: "¿Hacen envíos a todo el país?",
      answer:
        "Sí, realizamos domicilios locales el mismo día y envíos nacionales a toda Colombia con Coordinadora, Servientrega, Envía, TCC e InterRapidísimo.",
    },
    {
      id: "faq-pagos",
      question: "¿Qué medios de pago aceptan?",
      answer:
        "Aceptamos únicamente los medios de pago habilitados en la configuración del negocio. Consúltanos y te confirmamos las opciones vigentes para tu pedido.",
    },
    {
      id: "faq-garantia",
      question: "¿Cómo funciona la garantía o cambios?",
      answer:
        "Si tu producto llega con algún inconveniente, escríbenos dentro de los primeros 5 días hábiles y un asesor gestionará el cambio sin costo adicional.",
    },
  ],
  autoQuoteServices: true,
  servicesNote:
    "Incluye cálculo estimado de domicilio local y tarifa base de envío nacional según ciudad de destino.",
  businessHoursEnabled: true,
  openTime: "08:00",
  closeTime: "20:00",
  workDays: [
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
  ],
  outOfHoursMessage:
    "Hola, en este momento estamos fuera de nuestro horario de atención (8:00 a 20:00). Déjanos tu consulta o pedido y nuestro equipo te responderá a primera hora.",
  masterAutoReply: true,
  whatsappConnected: true,
  whatsappNumber: "",
  knowledgeNotes:
    "Domicilios locales, retiros en tienda y envíos nacionales según las modalidades y medios de pago habilitados en la configuración del negocio.",
  templates: [
    {
      id: "tpl-menu",
      key: "menu",
      label: "Catálogo y menú",
      text: "Hola, aquí puedes revisar nuestros productos disponibles con precios actualizados. Cuéntame cuál te interesa y te ayudo a armar tu pedido.",
    },
    {
      id: "tpl-location",
      key: "location",
      label: "Ubicación y horarios",
      text: "Atendemos de lunes a sábado de 8:00 a. m. a 8:00 p. m. Realizamos domicilios en la ciudad, retiros en tienda y envíos a todo el país.",
    },
    {
      id: "tpl-payment",
      key: "payment",
      label: "Medios de pago",
      text: "Aceptamos únicamente los medios de pago habilitados en la configuración del negocio. Indícanos cómo deseas pagar y te confirmamos las opciones vigentes.",
    },
    {
      id: "tpl-tracking",
      key: "tracking",
      label: "Seguimiento de pedido",
      text: "Con gusto reviso el estado de tu envío. Compárteme el código de tu pedido (por ejemplo P-010) y te confirmo la transportadora y tu número de guía.",
    },
  ],
};

const WEEKDAYS_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10 && digits.startsWith("3")) {
    return `+57${digits}`;
  }
  return `+${digits}`;
}

export function phonesMatch(a: string, b: string): boolean {
  const digitsA = a.replace(/\D/g, "");
  const digitsB = b.replace(/\D/g, "");
  if (!digitsA || !digitsB) return false;
  if (digitsA.length >= 10 && digitsB.length >= 10) {
    return digitsA.slice(-10) === digitsB.slice(-10);
  }
  return digitsA === digitsB;
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return "CL";
}

export function formatHour(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatChatListTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000,
  );

  if (diffDays <= 0) {
    return formatHour(iso);
  }
  if (diffDays < 7) {
    return WEEKDAYS_ES[date.getDay()] ?? "";
  }
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return "ahora";
  if (diffMinutes < 60) return `hace ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  return `hace ${diffDays} d`;
}

export function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]*>/g, "").replace(/\s{2,}/g, " ").trim();
}

export function getLastVisibleMessage(
  conv: Conversation,
): ConversationMessage | undefined {
  for (let i = conv.messages.length - 1; i >= 0; i -= 1) {
    if (!conv.messages[i].isInternalNote) {
      return conv.messages[i];
    }
  }
  return undefined;
}

export function classifyIntention(
  conv: Conversation,
  linkedOrders: Order[],
): ConversationIntention {
  const customerTexts = conv.messages
    .filter((msg) => msg.author === "customer" && !msg.isInternalNote)
    .map((msg) => normalizeText(msg.text))
    .join(" ");

  if (
    /(reclamo|queja|problema|danado|equivocado|incompleto|no llego|no ha llegado|reembolso|devolucion|cancelar|cancelado|demora|retraso|novedad|mal estado|falta|error)/.test(
      customerTexts,
    )
  ) {
    return "claim";
  }

  if (
    /(guia|rastreo|tracking|donde va|en camino|estado de mi pedido|seguimiento|transportadora|ya salio|cuando llega|repartidor|mensajero|mi pedido)/.test(
      customerTexts,
    )
  ) {
    return "track_order";
  }

  const hasInTransitOrder = linkedOrders.some(
    (order) => order.stage === "in_transit" || order.stage === "ready",
  );
  if (
    hasInTransitOrder &&
    /(llega|envio|entrega|pedido|despacho)/.test(customerTexts)
  ) {
    return "track_order";
  }

  if (
    /(quiero pedir|pedir|comprar|encargar|me llevo|confirmar|confirmo|comprobante|transferencia|nequi|daviplata|pagar|pago|domicilio|enviamelo|ordenar|cotizacion)/.test(
      customerTexts,
    ) ||
    linkedOrders.some((order) => order.stage !== "cancelled")
  ) {
    return "buy";
  }

  return "inquire";
}

export function derivePipelineStage(
  conv: Conversation,
  linkedOrders: Order[],
): PipelineStageId | null {
  if (conv.status === "closed") {
    return null;
  }

  if (linkedOrders.length > 0) {
    const activeOrders = linkedOrders
      .filter(
        (order) => order.stage !== "delivered" && order.stage !== "cancelled",
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    if (activeOrders.length === 0) {
      return null;
    }

    const latest = activeOrders[0];
    if (
      (latest.stage === "preparing" ||
        latest.stage === "ready" ||
        latest.stage === "in_transit") &&
      latest.paid
    ) {
      return null;
    }

    if (!latest.paid && latest.paymentMethod === "transfer") {
      return "payment_validation";
    }

    if (latest.stage === "new") {
      return "closing";
    }

    if (latest.stage === "confirmed") {
      return "payment_validation";
    }

    return null;
  }

  const visibleMessages = conv.messages.filter((msg) => !msg.isInternalNote);
  const recentCustomerText = visibleMessages
    .filter((msg) => msg.author === "customer")
    .slice(-3)
    .map((msg) => normalizeText(msg.text))
    .join(" ");

  if (
    /(confirmo|me lo llevo|direccion es|enviamelo|listo pido|quiero cerrar|aparta|cerrar el pedido|comprobante|ya pague|ya transferi)/.test(
      recentCustomerText,
    )
  ) {
    return "closing";
  }

  if (visibleMessages.length >= 4) {
    return "follow_up";
  }

  const outboundTexts = visibleMessages
    .filter((msg) => msg.author === "bot" || msg.author === "agent")
    .map((msg) => normalizeText(msg.text))
    .join(" ");

  if (
    /(\$|precio|catalogo|menu|disponible|te recomiendo|combo|oferta|envio gratis)/.test(
      outboundTexts,
    )
  ) {
    return "offer_sent";
  }

  return "initial_contact";
}

export function deriveCrmStage(
  conv: Conversation,
  linkedOrders: Order[],
): CrmStageId {
  if (linkedOrders.some((order) => order.stage !== "cancelled")) {
    return "customer";
  }

  if (
    linkedOrders.length > 0 &&
    linkedOrders.every((order) => order.stage === "cancelled")
  ) {
    return "lost";
  }

  if (conv.status === "closed") {
    return "lost";
  }

  const visibleMessages = conv.messages.filter((msg) => !msg.isInternalNote);
  const customerTexts = visibleMessages
    .filter((msg) => msg.author === "customer")
    .map((msg) => normalizeText(msg.text))
    .join(" ");

  if (
    classifyIntention(conv, linkedOrders) === "buy" ||
    /(precio|cuanto cuesta|cotiz|disponible|catalogo|combo|quiero|pedir|comprar|talla|envio)/.test(
      customerTexts,
    )
  ) {
    return "interested";
  }

  if (
    visibleMessages.length >= 2 &&
    visibleMessages.some(
      (msg) => msg.author === "bot" || msg.author === "agent",
    )
  ) {
    return "in_conversation";
  }

  return "new";
}

export function matchesDateFilter(
  iso: string,
  filter: DateFilter,
  now: Date = new Date(),
): boolean {
  if (filter === "all") return true;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfYesterday = new Date(startOfToday.getTime() - 86_400_000);

  switch (filter) {
    case "today":
      return date.getTime() >= startOfToday.getTime();
    case "yesterday":
      return (
        date.getTime() >= startOfYesterday.getTime() &&
        date.getTime() < startOfToday.getTime()
      );
    case "7d":
      return date.getTime() >= now.getTime() - 7 * 86_400_000;
    case "30d":
      return date.getTime() >= now.getTime() - 30 * 86_400_000;
    case "month":
      return (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    default:
      return true;
  }
}

export function formatOrderNotificationMessage(
  eventType: OrderNotificationEventType,
  order: Order,
  businessName: string,
  profile?: OrdersProfileId,
): string {
  const firstName = order.customerName.trim().split(/\s+/)[0] || "cliente";
  const brand = businessName.trim() || "nuestra tienda";
  const profileStageLabels = profile ? getProfilePreset(profile).stageLabels : undefined;
  const profileStageLabel =
    order.stage === "preparing"
      ? profileStageLabels?.preparing
      : order.stage === "ready"
        ? profileStageLabels?.ready
        : order.stage === "in_transit"
          ? profileStageLabels?.in_transit
          : undefined;
  const stageLabel = profileStageLabel ?? STAGE_LABELS[order.stage] ?? order.stage;

  switch (eventType) {
    case "confirmed":
      return `Hola ${firstName}, en ${brand} confirmamos tu pedido ${order.code} por ${formatCOP(order.total)}. Te avisaremos apenas pase a preparación.`;
    case "preparing":
      if (profile === "food") {
        return `Hola ${firstName}, tu pedido ${order.code} ya entró en cocina en ${brand}. Muy pronto saldrá recién preparado.`;
      }
      if (profile === "fashion") {
        return `Hola ${firstName}, ya estamos empacando tu pedido ${order.code} en ${brand}. Te avisaremos apenas quede listo para despacho.`;
      }
      if (profile === "services") {
        return `Hola ${firstName}, tu solicitud ${order.code} ya está en atención con nuestro equipo en ${brand}.`;
      }
      return `Hola ${firstName}, ya estamos preparando tu pedido ${order.code} en ${brand}. Muy pronto estará listo.`;
    case "ready":
      if (profile === "services") {
        return `Hola ${firstName}, tu servicio ${order.code} en ${brand} ya está por finalizar.`;
      }
      if (profile === "food" && order.modality !== "pickup") {
        return `Hola ${firstName}, tu pedido ${order.code} ya salió de cocina en ${brand} y está listo para salir a domicilio.`;
      }
      return order.modality === "pickup"
        ? `¡Buenas noticias, ${firstName}! Tu pedido ${order.code} ya está listo para recoger en ${brand}.`
        : `Hola ${firstName}, tu pedido ${order.code} ya está empacado y listo para despacho desde ${brand}.`;
    case "in_transit":
      if (profile === "services") {
        return `Hola ${firstName}, tu servicio ${order.code} con ${brand} ya se encuentra en curso.`;
      }
      if (profile === "fashion" && order.carrier && order.trackingNumber) {
        return `¡Tu pedido ${order.code} fue despachado! Salió con ${order.carrier} bajo la guía ${order.trackingNumber}.`;
      }
      return order.carrier && order.trackingNumber
        ? `¡Tu pedido ${order.code} va en camino! Salió con ${order.carrier} bajo la guía ${order.trackingNumber}.`
        : `¡Tu pedido ${order.code} va en camino! Nuestro repartidor se dirige hacia tu dirección.`;
    case "delivered":
      return `¡Pedido ${order.code} entregado! Gracias por confiar en ${brand}, ${firstName}. Si necesitas algo más, escríbenos por este chat.`;
    case "cancelled":
      return `Hola ${firstName}, te informamos que tu pedido ${order.code} en ${brand} fue cancelado${order.cancellationReason ? ` (${order.cancellationReason})` : ""}. Si deseas reprogramarlo, respóndenos aquí.`;
    case "paid":
      return `¡Pago confirmado, ${firstName}! Registramos el abono de ${formatCOP(order.total)} para tu pedido ${order.code} en ${brand}.`;
    case "delivery_incident":
      return `Hola ${firstName}, se presentó una novedad en la entrega de tu pedido ${order.code}${order.carrier ? ` con ${order.carrier}` : ""}. Un asesor de ${brand} te ayudará a coordinar el reintento cuanto antes.`;
    case "advanced":
    default:
      return `Hola ${firstName}, actualizamos tu pedido ${order.code} en ${brand} al estado: ${stageLabel}.`;
  }
}

const ENABLED_PAYMENT_LABELS: Record<PaymentMethodId, string> = {
  cash_on_delivery: "efectivo contra entrega",
  bank_transfer: "transferencia bancaria",
  payment_link: "enlace de pago",
  in_store: "pago en tienda",
};

const LEGACY_DEFAULT_PAYMENT_ANSWERS = new Set([
  normalizeText("Aceptamos transferencia Bancolombia, Nequi, Daviplata, tarjeta de crédito/débito, link de pago y efectivo contra entrega."),
  normalizeText("Puedes pagar por transferencia Bancolombia, Nequi, Daviplata, tarjeta de crédito/débito o efectivo contra entrega. Si ya transferiste, envíanos el comprobante por aquí."),
  normalizeText("Aceptamos transferencia Bancolombia, Nequi, Daviplata, tarjeta y contra entrega."),
  normalizeText(DEFAULT_CHANNEL_CONFIG.faqs.find((item) => item.id === "faq-pagos")?.answer ?? ""),
  normalizeText(DEFAULT_CHANNEL_CONFIG.templates.find((item) => item.key === "payment")?.text ?? ""),
]);

function joinSpanishList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} y ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

export function buildPaymentMethodsReply(methods?: readonly PaymentMethodId[]): string {
  const unique = [...new Set(methods ?? [])].filter(
    (id): id is PaymentMethodId => id in ENABLED_PAYMENT_LABELS,
  );
  if (unique.length === 0) {
    return "Por ahora no tenemos medios de pago configurados en este canal. Puedes verificar los medios habilitados en la configuración de Pagos del negocio o con un asesor.";
  }
  const formatted = joinSpanishList(unique.map((id) => ENABLED_PAYMENT_LABELS[id]));
  const transferHint = unique.includes("bank_transfer")
    ? " Si pagas por transferencia, envíanos el comprobante por aquí."
    : "";
  return `Actualmente aceptamos únicamente: ${formatted}.${transferHint}`;
}

function isDefaultPaymentCopy(text?: string): boolean {
  if (!text || !text.trim()) return true;
  return LEGACY_DEFAULT_PAYMENT_ANSWERS.has(normalizeText(text));
}

export function generateLocalBotReply(
  customerText: string,
  conv: Conversation,
  linkedOrders: Order[],
  catalogProducts: CatalogProduct[],
  config: ChannelConfigState,
  enabledPaymentMethods?: readonly PaymentMethodId[],
): BotReplyResult {
  const normalized = normalizeText(customerText);
  const firstName = conv.contact.name.trim().split(/\s+/)[0] || "hola";
  const sortedOrders = [...linkedOrders].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const latestOrder = sortedOrders[0];

  const tonePrefix =
    config.personality === "professional"
      ? `Estimado/a ${firstName}, `
      : config.personality === "concise"
        ? ""
        : `¡Hola ${firstName}! `;

  // 1. Human escalation or claim
  if (
    /(asesor|humano|persona|agente|reclamo|queja|problema|danado|equivocado|cancelar|reembolso|devolucion|mal estado|no ha llegado|no llego)/.test(
      normalized,
    )
  ) {
    return {
      text: `${tonePrefix}entiendo la situación y quiero que la resolvamos rápido. Ya escalé esta conversación a un asesor humano para que revise tu caso personalmente en los próximos minutos.`,
      requestHuman: true,
      traceability: {
        flow: "Escalamiento a asesor",
        moduleTag: "Soporte",
        suggestedAction: "Tomar conversación y validar caso del cliente",
        confidence: 0.96,
        ...(latestOrder ? { orderId: latestOrder.id } : {}),
      },
    };
  }

  const faq = config.faqs.find((item) => normalizeText(item.question) === normalized);
  if (faq) {
    const isPaymentFaq =
      faq.id === "faq-pagos" ||
      /(medios de pago|formas de pago|metodos de pago|como pagar|como puedo pagar)/.test(
        normalizeText(faq.question),
      );
    const answerText =
      isPaymentFaq && isDefaultPaymentCopy(faq.answer)
        ? buildPaymentMethodsReply(enabledPaymentMethods)
        : faq.answer;
    return {
      text: answerText,
      traceability: {
        flow: "Preguntas frecuentes",
        moduleTag: "Atención",
        suggestedAction: "Verificar respuesta",
        confidence: 1,
      },
    };
  }

  // 2. Order tracking
  if (
    /(pedido|guia|rastreo|tracking|donde va|estado|cuando llega|envio|camino|transportadora)/.test(
      normalized,
    )
  ) {
    if (latestOrder) {
      const stageLabel = STAGE_LABELS[latestOrder.stage] ?? latestOrder.stage;
      const trackingSnippet =
        latestOrder.carrier && latestOrder.trackingNumber
          ? ` Va con ${latestOrder.carrier} y tu número de guía es ${latestOrder.trackingNumber}.`
          : "";
      const paymentSnippet = latestOrder.paid
        ? " El pago ya está confirmado."
        : ` Tiene saldo pendiente de ${formatCOP(latestOrder.total)}.`;
      return {
        text: `${tonePrefix}tu pedido ${latestOrder.code} (${formatCOP(latestOrder.total)}) se encuentra en estado "${stageLabel}".${trackingSnippet}${paymentSnippet}`,
        traceability: {
          flow: "Seguimiento de pedido",
          moduleTag: "Pedidos",
          suggestedAction: "Compartir actualización logística",
          confidence: 0.95,
          orderId: latestOrder.id,
        },
      };
    }

    const trackingTpl = config.templates.find((tpl) => tpl.key === "tracking");
    return {
      text:
        trackingTpl?.text ??
        `${tonePrefix}compárteme tu código de pedido (ej. P-010) o el teléfono con el que compraste para revisar el seguimiento de inmediato.`,
      traceability: {
        flow: "Consulta de seguimiento",
        moduleTag: "Pedidos",
        suggestedAction: "Solicitar código de pedido",
        confidence: 0.88,
      },
    };
  }

  // 3. Payment & verification
  if (
    /(pago|pagar|nequi|daviplata|transferencia|bancolombia|tarjeta|contra entrega|efectivo|comprobante|cuenta|pse|link|enlace)/.test(
      normalized,
    )
  ) {
    const paymentTpl = config.templates.find((tpl) => tpl.key === "payment");
    const unpaidOrder = sortedOrders.find(
      (order) => !order.paid && order.stage !== "cancelled",
    );
    const acceptsRemoteProof =
      enabledPaymentMethods === undefined
        ? false
        : enabledPaymentMethods.includes("bank_transfer") ||
          enabledPaymentMethods.includes("payment_link");
    const extra = unpaidOrder
      ? acceptsRemoteProof
        ? ` Veo pendiente tu pedido ${unpaidOrder.code} por ${formatCOP(unpaidOrder.total)}; apenas envíes el comprobante lo marcamos como pagado.`
        : ` Veo pendiente tu pedido ${unpaidOrder.code} por ${formatCOP(unpaidOrder.total)}.`
      : "";
    const baseText = isDefaultPaymentCopy(paymentTpl?.text)
      ? buildPaymentMethodsReply(enabledPaymentMethods)
      : paymentTpl!.text;
    return {
      text: `${baseText}${extra}`,
      traceability: {
        flow: "Validación de pago",
        moduleTag: "Pagos",
        suggestedAction: unpaidOrder
          ? `Verificar pago de ${unpaidOrder.code}`
          : "Confirmar medio de pago",
        confidence: 0.93,
        ...(unpaidOrder ? { orderId: unpaidOrder.id } : {}),
      },
    };
  }

  // 4. Hours & location
  if (
    /(ubicacion|direccion|horario|donde estan|tienda|recoger|abierto|hora)/.test(
      normalized,
    )
  ) {
    const days =
      config.workDays.length > 0 ? config.workDays.join(", ") : "Lunes a Sábado";
    return {
      text: `${tonePrefix}atendemos ${days} de ${config.openTime} a ${config.closeTime}. Hacemos domicilios en la ciudad, retiros en tienda y envíos nacionales.`,
      traceability: {
        flow: "Información de tienda",
        moduleTag: "Atención",
        suggestedAction: "Confirmar modalidad de entrega",
        confidence: 0.91,
      },
    };
  }

  // 5. Catalog / product match
  const availableProducts = catalogProducts.filter((product) => product.available);
  const matchedProducts = availableProducts.filter((product) => {
    const nameTokens = normalizeText(product.name)
      .split(/\s+/)
      .filter((token) => token.length >= 4);
    return nameTokens.some((token) => normalized.includes(token));
  });

  if (
    matchedProducts.length > 0 ||
    /(catalogo|menu|precio|precios|cuanto cuesta|productos|disponible|opciones|combos|oferta)/.test(
      normalized,
    )
  ) {
    const featured =
      matchedProducts.length > 0
        ? matchedProducts.slice(0, 3)
        : availableProducts.slice(0, 4);
    if (featured.length > 0) {
      const list = featured
        .map((item) => `• ${item.name} — ${formatCOP(item.price)}`)
        .join("\n");
      return {
        text: `${tonePrefix}estas son las opciones disponibles ahora mismo:\n${list}\n\nSi deseas pedir alguna, indícame cantidad y dirección de entrega.`,
        traceability: {
          flow: "Consulta de catálogo",
          moduleTag: "Catálogo",
          suggestedAction: "Recomendar producto y cerrar pedido",
          confidence: 0.92,
        },
      };
    }

    const menuTpl = config.templates.find((tpl) => tpl.key === "menu");
    return {
      text:
        menuTpl?.text ??
        `${tonePrefix}cuéntame qué producto estás buscando y te comparto disponibilidad y precio de inmediato.`,
      traceability: {
        flow: "Consulta de catálogo",
        moduleTag: "Catálogo",
        suggestedAction: "Enviar catálogo actualizado",
        confidence: 0.87,
      },
    };
  }

  // 6. Purchase intent
  if (
    /(quiero|pedir|comprar|llevo|ordenar|domicilio|encargar|cotizar)/.test(
      normalized,
    )
  ) {
    return {
      text: `${tonePrefix}con mucho gusto te ayudo a registrar tu pedido. Confírmame por favor: 1) productos y cantidades, 2) dirección o si recoges en tienda, y 3) medio de pago preferido.`,
      traceability: {
        flow: "Captura de pedido",
        moduleTag: "Ventas",
        suggestedAction: "Crear pedido desde conversación",
        confidence: 0.9,
      },
    };
  }

  // 7. General fallback
  return {
    text: `${tonePrefix}recibí tu mensaje. Puedo ayudarte con nuestro catálogo y precios, tomar un pedido nuevo, revisar el seguimiento de una entrega o validar un pago. ¿Qué necesitas hoy?`,
    traceability: {
      flow: "Asistente general",
      moduleTag: "Bot IA",
      suggestedAction: "Clasificar necesidad del cliente",
      confidence: 0.82,
    },
  };
}

export function generateAgentSuggestion(
  conv: Conversation,
  linkedOrders: Order[],
): string {
  const firstName = conv.contact.name.trim().split(/\s+/)[0] || "cliente";
  const intention = classifyIntention(conv, linkedOrders);
  const sortedOrders = [...linkedOrders].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const latestOrder = sortedOrders[0];

  if (intention === "claim") {
    if (latestOrder) {
      return `Hola ${firstName}, ya reviso personalmente tu pedido ${latestOrder.code}. Permíteme un minuto para validar el estado con logística y darte una solución concreta hoy mismo.`;
    }
    return `Hola ${firstName}, lamento el inconveniente. Ya estoy revisando tu caso directamente para darte una respuesta clara y resolverlo cuanto antes.`;
  }

  if (intention === "track_order" && latestOrder) {
    if (latestOrder.carrier && latestOrder.trackingNumber) {
      return `Hola ${firstName}, acabo de verificar tu pedido ${latestOrder.code}: va en camino con ${latestOrder.carrier} bajo la guía ${latestOrder.trackingNumber}. Avísame si necesitas ayuda con la entrega.`;
    }
    const label = STAGE_LABELS[latestOrder.stage] ?? latestOrder.stage;
    return `Hola ${firstName}, tu pedido ${latestOrder.code} está actualmente en estado "${label}". Apenas tenga el siguiente avance te escribo de una vez.`;
  }

  const unpaid = sortedOrders.find(
    (order) => !order.paid && order.stage !== "cancelled",
  );
  if (unpaid) {
    return `Hola ${firstName}, ya tengo listo tu pedido ${unpaid.code} por ${formatCOP(unpaid.total)}. Si ya realizaste la transferencia, compárteme el comprobante para confirmar el pago.`;
  }

  if (intention === "buy") {
    return `Hola ${firstName}, ¡qué gusto saludarte! Cuéntame qué referencias y cantidades deseas confirmar junto con tu dirección para dejar listo tu pedido.`;
  }

  return `Hola ${firstName}, gracias por escribirnos. ¿En qué producto o pedido te puedo ayudar hoy?`;
}

function classifySentiment(
  conv: Conversation,
  linkedOrders: Order[],
): "positive" | "neutral" | "negative" {
  const customerText = conv.messages
    .filter((msg) => msg.author === "customer" && !msg.isInternalNote)
    .map((msg) => normalizeText(msg.text))
    .join(" ");

  if (
    /(reclamo|queja|problema|danado|demora|retraso|cancelar|mal|molesto|nunca llego|no llego|equivocado|error|cancelado)/.test(
      customerText,
    ) ||
    (conv.needsAttention &&
      linkedOrders.some((order) => order.stage === "cancelled"))
  ) {
    return "negative";
  }

  if (
    /(gracias|excelente|perfecto|genial|super|encanto|buenisimo|listo|mil gracias|chevere|delicioso|recomiendo)/.test(
      customerText,
    ) ||
    linkedOrders.some((order) => order.stage === "delivered")
  ) {
    return "positive";
  }

  return "neutral";
}

export function computeConversationAnalytics(
  conversations: Conversation[],
  orders: Order[],
  period: AnalyticsPeriod,
  now: Date = new Date(),
): ConversationAnalyticsSummary {
  const dateFilter: DateFilter =
    period === "today" ? "today" : period === "week" ? "7d" : "30d";

  const scoped = conversations.filter((conv) =>
    matchesDateFilter(conv.lastActivityAt, dateFilter, now),
  );

  const total = scoped.length;
  let botResolvedCount = 0;
  let orderConversionCount = 0;
  let totalResponseMinutes = 0;
  let responseSamples = 0;

  const sentiment = { positive: 0, neutral: 0, negative: 0 };
  const intents: Record<ConversationIntention, number> = {
    inquire: 0,
    buy: 0,
    track_order: 0,
    claim: 0,
  };

  for (const conv of scoped) {
    const linked = orders.filter(
      (order) =>
        phonesMatch(order.customerPhone, conv.contact.phone) ||
        conv.messages.some((msg) => msg.orderId === order.id),
    );

    const visibleMessages = conv.messages.filter((msg) => !msg.isInternalNote);
    const hasBotReply = visibleMessages.some((msg) => msg.author === "bot");
    const hasAgentReply = visibleMessages.some((msg) => msg.author === "agent");

    if (
      hasBotReply &&
      !hasAgentReply &&
      !conv.needsAttention &&
      conv.attentionMode === "bot"
    ) {
      botResolvedCount += 1;
    }

    if (linked.some((order) => order.stage !== "cancelled")) {
      orderConversionCount += 1;
    }

    for (let i = 0; i < visibleMessages.length - 1; i += 1) {
      const current = visibleMessages[i];
      const next = visibleMessages[i + 1];
      if (
        current.author === "customer" &&
        (next.author === "bot" || next.author === "agent")
      ) {
        const diffMs =
          new Date(next.createdAt).getTime() -
          new Date(current.createdAt).getTime();
        if (Number.isFinite(diffMs) && diffMs >= 0) {
          totalResponseMinutes += diffMs / 60_000;
          responseSamples += 1;
        }
      }
    }

    const intent = classifyIntention(conv, linked);
    intents[intent] += 1;

    const mood = classifySentiment(conv, linked);
    sentiment[mood] += 1;
  }

  return {
    period,
    total,
    botResolvedCount,
    botResolutionRate:
      total > 0 ? Math.round((botResolvedCount / total) * 100) : 0,
    avgResponseMinutes:
      responseSamples > 0
        ? Math.round((totalResponseMinutes / responseSamples) * 10) / 10
        : 0,
    orderConversionCount,
    orderConversionRate:
      total > 0 ? Math.round((orderConversionCount / total) * 100) : 0,
    sentiment,
    intents,
  };
}
