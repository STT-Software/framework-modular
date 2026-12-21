import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { conversationsApi, type ConversationSession } from "../../../api/pedidosOperationApi";
import { DEFAULT_CHANNEL_CONFIG, type Conversation } from "../../domain/conversationsDomain";
import { ConversationsStore } from "../../stores/ConversationsStore";
import { OrdersStore } from "../../stores/OrdersStore";
import { ChannelConfigView } from "./ChannelConfigView";

function setup() {
  const session: ConversationSession = { role: "admin", withToken: call => call("token") };
  const api = conversationsApi("business", session);
  return { api, store: new ConversationsStore("business", session, api) };
}

describe("Local conversation channels", () => {
  const local = { whatsappConnected: false, modelName: "local-rules" };

  it("shows only the local engine even with legacy settings", async () => {
    expect(DEFAULT_CHANNEL_CONFIG).toMatchObject(local);
    const { store, api } = setup();
    const legacy = { ...DEFAULT_CHANNEL_CONFIG, whatsappConnected: true, modelName: "old-provider" };
    vi.spyOn(api, "list").mockResolvedValue({
      channelConfig: legacy, conversations: [], owners: [], layout: null,
      assistance: { version: 0, enabled: false }, timezone: "America/Bogota",
    });
    await store.load();
    expect(store.loaded).toBe(true);
    expect(store.channelConfig).toMatchObject(local);
    const configure = vi.spyOn(api, "configure").mockResolvedValue(legacy);
    await store.updateChannelConfig({ whatsappConnected: true, modelName: "old-provider" });
    expect(configure).toHaveBeenCalledWith(local);
    expect(store.channelConfig).toMatchObject(local);

    const hub = renderToStaticMarkup(createElement(ChannelConfigView, {
      store, ordersStore: new OrdersStore("business"), catalogProducts: [],
    }));
    expect(hub).toContain("Modo local · Sin conexión externa");
    expect(hub).toContain("Motor local de reglas (demostración)");
    expect(hub).not.toMatch(/conectado|reconectar|código QR|old-provider|gemini|gpt-|claude/i);
  });

  it.each(["whatsapp", "messenger", "instagram"] as const)(
    "supports local incoming and operator messages on %s", async channel => {
      const { store, api } = setup();
      const phone = "3112223344";
      const now = new Date().toISOString();
      const thread: Conversation = {
        id: "thread", businessId: "business", version: 1, channel,
        contact: { name: "Cliente", phone, avatarColor: "#475569" },
        status: "open", attentionMode: "bot", needsAttention: false, aiActive: true,
        unreadCount: 0, starred: false, assignedOperatorId: null, assignedOperatorName: null,
        lastActivityAt: now, createdAt: now, updatedAt: now, messages: [], events: [],
        pipelineOverride: null, crmStageOverride: null,
      };
      const inbound = vi.spyOn(api, "inbound").mockResolvedValue(thread);
      const message = vi.spyOn(api, "message").mockResolvedValue({ ...thread, attentionMode: "human" });

      expect(store.channelConfig.whatsappConnected).toBe(false);
      expect(store.isChannelAvailable(channel)).toBe(true);
      expect((await store.inbound({ channel, phone, text: "Hola" })).ok).toBe(true);
      expect(inbound).toHaveBeenCalledWith(expect.objectContaining({ channel, phone, text: "Hola" }));
      expect((await store.sendAgentMessage(thread.id, "Buen día")).ok).toBe(true);
      expect(message).toHaveBeenCalledWith(thread.id, "Buen día", false);
      expect(store.byId(thread.id)?.attentionMode).toBe("human");
    },
  );
});
