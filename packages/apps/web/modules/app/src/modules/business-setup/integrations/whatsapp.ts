import { cloudMenuLabels } from "./menu";

const eventIds = ["turn-created", "turn-called", "order-confirmed", "order-ready"] as const;
export type EventId = (typeof eventIds)[number];

export interface WhatsAppEvent {
  id: EventId;
  enabled: boolean;
  templateName: string;
  text: string;
}

const connectionActions = ["connect", "reconnect", "check", "disconnect"] as const;
const actions = [...connectionActions, "test", "save-event"] as const;
export type WhatsAppAction =
  | { action: (typeof connectionActions)[number] }
  | { action: "test"; eventId: EventId }
  | { action: "save-event"; eventId: EventId; enabled: boolean; text: string };

export interface WhatsAppSettings {
  businessId: string;
  businessName: string;
  mode: "demo";
  demoAvailable: boolean;
  version: number;
  status: "disconnected" | "demo-connected";
  line: { displayName: string; phone: string } | null;
  lastCheckedAt: string | null;
  events: WhatsAppEvent[];
  history: { action: WhatsAppAction["action"]; at: string; eventId?: EventId }[];
}

export function validateTemplateText(text: string): string | null {
  const content = text.trim();
  if (!content || content.length > 500) return "Escribe una plantilla de entre 1 y 500 caracteres.";
  if (/[{}]/.test(content.replace(/\{\{(?:negocio|codigo)\}\}/g, ""))) {
    return "Solo puedes usar las variables {{negocio}} y {{codigo}}.";
  }
  return null;
}

/** Only render a complete demo snapshot from the requested business. */
export function isWhatsAppSettings(value: unknown, businessId: string): value is WhatsAppSettings {
  const data = value as WhatsAppSettings | null;
  return (
    data?.businessId === businessId && typeof data.businessName === "string" &&
    data.mode === "demo" && typeof data.demoAvailable === "boolean" &&
    Number.isSafeInteger(data.version) && data.version >= 0 &&
    ((data.status === "disconnected" && data.line === null) ||
      (data.status === "demo-connected" && typeof data.line?.displayName === "string" && typeof data.line.phone === "string")) &&
    (data.lastCheckedAt === null || isDate(data.lastCheckedAt)) &&
    Array.isArray(data.events) && data.events.every((event) =>
      eventIds.includes(event?.id) && typeof event.enabled === "boolean" &&
      typeof event.templateName === "string" && typeof event.text === "string") &&
    Array.isArray(data.history) && data.history.every((entry) =>
      isDate(entry?.at) && actions.includes(entry.action) &&
      (entry.eventId === undefined || eventIds.includes(entry.eventId)))
  );
}

function isDate(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

const deliveryStatuses = ["queued", "sending", "uncertain", "accepted", "sent", "delivered", "read", "failed"] as const;
export type CloudDeliveryStatus = (typeof deliveryStatuses)[number];
export type WhatsAppCloudTest =
  | { enabled: false }
  | {
    enabled: true;
    ready: boolean;
    lastInbound: { id: string; text: string; at: string; canReply: boolean; menuState?: keyof typeof cloudMenuLabels } | null;
    outbound: { status: CloudDeliveryStatus; at: string } | null;
  };

export function isWhatsAppCloudTest(value: unknown): value is WhatsAppCloudTest {
  const data = value as WhatsAppCloudTest | null;
  if (data?.enabled === false) return true;
  if (data?.enabled !== true || typeof data.ready !== "boolean") return false;
  const { lastInbound, outbound } = data;
  return (
    (lastInbound === null || (typeof lastInbound?.id === "string" && !!lastInbound.id.trim() &&
      typeof lastInbound.text === "string" && isDate(lastInbound.at) && typeof lastInbound.canReply === "boolean" &&
      (lastInbound.menuState === undefined ||
        (typeof lastInbound.menuState === "string" && Object.hasOwn(cloudMenuLabels, lastInbound.menuState))))) &&
    (outbound === null || (deliveryStatuses.includes(outbound?.status) && isDate(outbound.at)))
  );
}

export function cloudReplyId(data: WhatsAppCloudTest | null): string | null {
  return data?.enabled && data.ready && data.lastInbound?.canReply && data.lastInbound.menuState === undefined &&
    !data.outbound ? data.lastInbound.id : null;
}

export type ReplyModule = "turnos" | "pedidos";
export const replyModuleNames: Record<ReplyModule, string> = { turnos: "Turnos", pedidos: "Pedidos" };

export interface PendingReply {
  id: string;
  at: string;
  text: string;
  senderLabel: string;
  quoted: boolean;
  advisor?: boolean;
  messageCount?: number;
}

export interface PendingReplies {
  connected: boolean;
  modules: ReplyModule[];
  total: number;
  items: PendingReply[];
}

export function isPendingReplies(value: unknown): value is PendingReplies {
  const data = value as PendingReplies | null;
  return (
    typeof data?.connected === "boolean" && Array.isArray(data.modules) &&
    data.modules.every((module) => module === "turnos" || module === "pedidos") &&
    new Set(data.modules).size === data.modules.length &&
    Number.isSafeInteger(data.total) && Array.isArray(data.items) && data.total >= data.items.length &&
    data.items.every((item) => typeof item?.id === "string" && !!item.id.trim() && isDate(item.at) &&
      typeof item.text === "string" && typeof item.senderLabel === "string" && typeof item.quoted === "boolean" &&
      (item.advisor === undefined || typeof item.advisor === "boolean") &&
      (item.messageCount === undefined || (Number.isSafeInteger(item.messageCount) && item.messageCount > 0))) &&
    new Set(data.items.map((item) => item.id)).size === data.items.length
  );
}
