import { createElement, type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { incidentsApi, type PedidosOperationSession } from "../../api/pedidosOperationApi";
import { createSeedOrders } from "../domain/order";
import { ConversationsStore } from "../stores/ConversationsStore";
import { IncidentStore } from "../stores/IncidentStore";
import { OrdersStore } from "../stores/OrdersStore";
import { OrderDetailModal } from "./OrderDetailModal";
import type { ConversationMessage } from "../domain/conversationsDomain";
import { LOCAL_CHAT, orderDetailTabs } from "./orderDetailTabs";

vi.mock("./Dialog", () => ({ Modal: ({ children }: PropsWithChildren) => children }));

function message(id: string, fields: Partial<ConversationMessage> = {}): ConversationMessage {
  return {
    id,
    conversationId: "thread",
    author: "agent",
    text: "Mensaje de prueba",
    createdAt: "2026-12-22T12:00:00.000Z",
    ...fields,
  };
}

describe("order detail tabs", () => {
  it("renders no chat badge for legacy order automations without a conversation", () => {
    const [order] = createSeedOrders();
    expect(order.automations.length).toBeGreaterThan(0);
    const session: PedidosOperationSession = { role: "admin", withToken: call => call("token") };
    const ordersStore = new OrdersStore("business");
    const markup = renderToStaticMarkup(createElement(OrderDetailModal, {
      open: true, order, businessName: "Café", operatorName: "Ana", allowedStages: ["confirmation"],
      ordersStore, incidentsStore: new IncidentStore(incidentsApi("business", session), ordersStore, "America/Bogota"),
      conversationsStore: new ConversationsStore("business", session),
      onClose: vi.fn(), onOpenChat: vi.fn(),
    }));
    const navigation = markup.match(/<nav.*?<\/nav>/s)?.[0].replace(/<[^>]+>/g, "");
    expect(navigation).toBe("ResumenDetalleHistorialMensajes y chatNovedades");
    expect(markup).toContain("Abrir chat");
    expect(markup).not.toMatch(/WhatsApp \/ Chat|Devoluciones|Automatizaciones/);
  });

  it("shows only available sections, including empty chats for authorized users", () => {
    const { tabs } = orderDetailTabs("order", [], 2);
    expect(tabs.map(tab => tab.label)).toEqual([
      "Resumen", "Detalle", "Historial", "Mensajes y chat", "Novedades",
    ]);
    expect(tabs.find(tab => tab.id === "chat")?.count).toBe(0);
    expect(tabs.find(tab => tab.id === "incidents")?.count).toBe(2);
    expect(orderDetailTabs("order", undefined, undefined).tabs.map(tab => tab.id))
      .toEqual(["summary", "detail", "history"]);
  });

  it("counts only recent outbound chat messages and notices for this order", () => {
    const thread = [
      message("notice", { author: "bot", authorName: "Bot IA", orderId: "order" }),
      message("incoming", { author: "customer" }),
      message("private", { isInternalNote: true }),
      message("other", { orderId: "another-order" }),
      message("response", { authorName: "Ana" }),
    ];
    const { tabs, recentChatOutbound } = orderDetailTabs("order", thread, 0);
    expect(tabs.find(tab => tab.id === "chat")?.count).toBe(2);
    expect(recentChatOutbound).toMatchObject([
      { id: "response", author: "Ana", linked: false },
      { id: "notice", author: "Asistente local", linked: true },
    ]);
  });

  it("uses the same eight most recent results for the counter and the list", () => {
    const thread = Array.from({ length: 10 }, (_, index) => message(String(index)));
    const traceability = { flow: "order", moduleTag: "orders", suggestedAction: "", confidence: 1 };
    thread.push(message("linked", { traceability: { ...traceability, orderId: "order" } }));
    thread.push(message("other", { traceability: { ...traceability, orderId: "other" } }));
    const { tabs, recentChatOutbound } = orderDetailTabs("order", thread, 0);
    expect(recentChatOutbound).toHaveLength(8);
    expect(recentChatOutbound[0]).toMatchObject({ id: "linked", linked: true });
    expect(tabs.find(tab => tab.id === "chat")?.count).toBe(recentChatOutbound.length);
    expect(thread[0].id).toBe("0");
  });

  it("describes local records without promising delivery or implying an AI provider", () => {
    expect(LOCAL_CHAT.open).toBe("Abrir chat local");
    expect(LOCAL_CHAT.notice).toContain("No se envían a WhatsApp");
    expect(LOCAL_CHAT.empty).toContain("Sin mensajes registrados");
    expect(Object.values(LOCAL_CHAT).join(" ")).not.toMatch(/en vivo|Bot IA|Bot Inteligente|notificaciones por WhatsApp/i);
  });
});
