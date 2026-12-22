import type { ConversationMessage } from "../domain/conversationsDomain";

const TABS = [
  { id: "summary", label: "Resumen" },
  { id: "detail", label: "Detalle" },
  { id: "history", label: "Historial" },
  { id: "chat", label: "Mensajes y chat" },
  { id: "incidents", label: "Novedades" },
] as const;

export type DetailTabId = (typeof TABS)[number]["id"];

export const LOCAL_CHAT = {
  open: "Abrir chat local",
  footer: "Abrir chat",
  notice: "Los mensajes y avisos se guardan en la consola local del negocio. No se envían a WhatsApp ni a otros canales de Meta.",
  empty: "Sin mensajes registrados para este pedido.",
  hint: "Los avisos del pedido y las respuestas del chat local aparecerán aquí.",
};

export function orderDetailTabs(
  orderId: string,
  messages: readonly ConversationMessage[] | undefined,
  incidentCount: number | undefined,
) {
  const recentChatOutbound = (messages ?? [])
    .filter((message) => {
      const linkedId = message.orderId ?? message.traceability?.orderId;
      return (message.author === "bot" || message.author === "agent") &&
        !message.isInternalNote && (!linkedId || linkedId === orderId);
    })
    .slice(-8)
    .reverse()
    .map((message) => ({
      id: message.id,
      text: message.text,
      createdAt: message.createdAt,
      author: message.author === "bot" ? "Asistente local" : message.authorName || "Asesor",
      linked: message.orderId === orderId || message.traceability?.orderId === orderId,
    }));

  const tabs = TABS.filter((tab) =>
    (tab.id !== "incidents" || incidentCount !== undefined) &&
    (tab.id !== "chat" || messages !== undefined),
  ).map((tab) => ({
    ...tab,
    count: tab.id === "chat" ? recentChatOutbound.length : tab.id === "incidents" ? incidentCount : 0,
  }));

  return { tabs, recentChatOutbound };
}
