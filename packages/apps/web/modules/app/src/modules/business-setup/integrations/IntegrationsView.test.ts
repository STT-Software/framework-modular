import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import IntegrationsView from "./IntegrationsView";
import { previewText } from "./MessagePreview";
import { AssignReplyDialog } from "./PendingRepliesPanel";
import { usePendingReplies } from "./usePendingReplies";
import { useWhatsAppCloudTest } from "./useWhatsAppCloudTest";
import { useWhatsAppSettings } from "./useWhatsAppSettings";
import type { PendingReplies, WhatsAppCloudTest, WhatsAppEvent, WhatsAppSettings } from "./whatsapp";

vi.mock("./useWhatsAppSettings", () => ({ useWhatsAppSettings: vi.fn() }));
vi.mock("./useWhatsAppCloudTest", () => ({ useWhatsAppCloudTest: vi.fn() }));
vi.mock("./usePendingReplies", () => ({ usePendingReplies: vi.fn() }));

const turn: WhatsAppEvent = {
  id: "turn-created", templateName: "turno_creado", enabled: true,
  text: "Turno {{codigo}} de {{negocio}}",
};
const initial: WhatsAppSettings = {
  businessId: "cafe", businessName: "Café Central", mode: "demo", demoAvailable: true,
  version: 0, line: null, status: "disconnected", lastCheckedAt: null, events: [turn], history: [],
};

function render(settings: WhatsAppSettings | null, whatsApp = true, data: WhatsAppCloudTest = { enabled: false },
  replies: PendingReplies | null = null) {
  vi.mocked(usePendingReplies).mockReturnValue({
    data: replies, busy: null, error: null, notice: null, refresh: vi.fn(), assign: vi.fn(), closeConversation: vi.fn(),
  });
  vi.mocked(useWhatsAppCloudTest).mockReturnValue({
    data, pending: null, error: null, refresh: vi.fn(), reply: vi.fn(),
  });
  vi.mocked(useWhatsAppSettings).mockReturnValue({
    settings, loading: false, saving: false, reload: vi.fn(), execute: vi.fn(),
    error: settings ? null : "La configuración cambió.",
  });
  return renderToStaticMarkup(createElement(StaticRouter, {
    location: "/business/setup/cafe/integrations",
    children: createElement(IntegrationsView, { businessId: "cafe", whatsApp, timezone: "America/Bogota" }),
  }));
}

describe("business integrations", () => {
  const item = { id: "private-message", senderLabel: "••• 123", at: "2026-12-28T17:01:00Z", text: "Hello <test>", quoted: true };
  const replies: PendingReplies = { connected: true, modules: ["turnos"], total: 1, items: [item] };

  it("shows pending replies only inside WhatsApp for a linked line, independently of either test", () => {
    const settings = { ...initial, demoAvailable: false };
    const disconnected = render(initial, true, undefined, { ...replies, connected: false });
    expect(disconnected).not.toContain("Respuestas por asignar");
    expect(disconnected).not.toContain(item.senderLabel);
    expect(render(initial, false, undefined, replies)).not.toContain("Respuestas por asignar");
    const html = render(settings, true, undefined, replies);
    expect(html).toContain("Respuestas por asignar");
    expect(html).toContain("Actualizar respuestas");
    expect(html).toContain("Cita un mensaje");
    expect(html).toContain(item.senderLabel);
    expect(html).toContain("Hello &lt;test&gt;");
    expect(html).not.toContain(item.id);
    expect(html).not.toContain("Responder por WhatsApp");
    expect(html).not.toContain("Simular prueba");
    expect(html).not.toContain("Confirmar asignación");
  });

  it("shows a clear empty state and explains how to reach replies after the first twenty", () => {
    const empty = render(initial, true, undefined, { ...replies, total: 0, items: [] });
    expect(empty).toContain("No hay respuestas pendientes");
    expect(empty).not.toContain("Mensajes pendientes");
    const items = Array.from({ length: 20 }, (_, index) => ({ ...item, id: String(index) }));
    expect(render(initial, true, undefined, { ...replies, total: 24, items })).toContain("Se muestran 20 de 24");
  });

  it("requires an explicit choice and confirmation, with only the modules returned by the server", () => {
    const dialog = (modules: PendingReplies["modules"]) => renderToStaticMarkup(createElement(AssignReplyDialog, {
      item, modules, dates: new Intl.DateTimeFormat("es-CO"), saving: false, close: vi.fn(), assign: vi.fn(), closeConversation: vi.fn(),
    }));
    const html = dialog(["turnos"]);
    expect(html).toContain('type="radio"');
    expect(html).toContain('value="turnos"');
    expect(html).not.toContain('value="pedidos"');
    expect(html).not.toContain("checked=");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Confirmar asignación/);
    expect(html).toContain("ni envía mensajes al cliente");
    expect(dialog([])).not.toContain("Confirmar asignación");
    expect(html).not.toContain("Cerrar conversación");
  });

  it("distinguishes an entire advisor conversation and requires a second decision to close it", () => {
    const advisor = { ...item, advisor: true, messageCount: 3 };
    const panel = render(initial, true, undefined, { ...replies, items: [advisor] });
    expect(panel).toContain("Solicita asesor");
    expect(panel).toContain("3 mensajes");
    const html = renderToStaticMarkup(createElement(AssignReplyDialog, {
      item: advisor, modules: ["pedidos"], dates: new Intl.DateTimeFormat("es-CO"),
      saving: false, close: vi.fn(), assign: vi.fn(), closeConversation: vi.fn(),
    }));
    expect(html).toContain("Se asignará toda la conversación");
    expect(html).toContain("Cerrar conversación");
    expect(html).not.toContain("Confirmar cierre");
  });

  it("links to the business-specific integration without initiating a connection", () => {
    const html = render(initial, false);
    expect(html).toContain('href="/business/setup/cafe/integrations/whatsapp"');
    expect(html).toContain("Sin conexión");
    expect(html).not.toContain('role="switch"');
  });

  it("allows a Turnos-only business to prepare notices without connecting or activating Pedidos", () => {
    const html = render(initial);
    expect(html).not.toContain("Cloud API");
    expect(html).not.toContain("Responder por WhatsApp");
    expect(html).toContain('href="/business/setup/cafe/integrations"');
    expect(html).toContain("Modo de prueba");
    expect(html).toContain("Conectar WhatsApp");
    expect(html).toContain("Turno T-024 de Café Central");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Editar plantilla de Turno creado");
    expect(html).not.toContain("Pedido");
    expect(html).not.toContain("Desconectar");
  });

  it("separates the real test from the simulator and offers only the fixed, eligible reply", () => {
    const at = "2026-12-28T17:01:00.000Z";
    const lastInbound = { id: "private-id", text: "Hello <test>", at, canReply: true };
    const test = { enabled: true, ready: true, lastInbound, outbound: null } as const;
    const html = render({ ...initial, demoAvailable: false }, true, test);
    expect(html).toContain("Prueba real de Cloud API");
    expect(html).toContain("Actualizar");
    expect(html).toContain("Hello &lt;test&gt;");
    expect(html).toContain(at);
    expect(html).not.toContain(lastInbound.id);
    expect(html).toContain("Recibimos tu mensaje de prueba en Necto.");
    expect(html).toContain("Responder por WhatsApp");
    expect(html).not.toContain("Simular prueba");
    expect(render(initial, false, test)).not.toContain("Cloud API");

    const notReady = render(initial, true, { ...test, ready: false });
    expect(notReady).toContain("claves en el servidor");
    const empty = render(initial, true, { ...test, lastInbound: null });
    expect(empty).toContain("cuenta de WhatsApp autorizada");
    const expired = render(initial, true, { ...test, lastInbound: { ...lastInbound, canReply: false } });
    expect(expired).toContain("Envía otro texto");
    const uncertain = render(initial, true, { ...test, outbound: { status: "uncertain", at } });
    expect(uncertain).toContain("Envío sin confirmar");
    const accepted = render(initial, true, { ...test, outbound: { status: "accepted", at } });
    expect(accepted).toContain("Aceptada por Meta");
    expect(accepted).not.toContain("Entregada");
    for (const state of [notReady, empty, expired, uncertain, accepted]) {
      expect(state).not.toContain("Responder por WhatsApp");
      expect(state).toContain("Simular prueba");
    }
  });

  it.each([
    ["menu", "Menú de bienvenida"], ["turnos", "Asignado a Turnos"], ["pedidos", "Asignado a Pedidos"],
    ["advisor", "Asesor solicitado"], ["closed", "Conversación finalizada"], ["opted-out", "Baja de mensajes"],
  ] as const)("shows the real menu outcome %s independently of delivery and hides manual replies", (menuState, label) => {
    const at = "2026-12-28T17:01:00Z";
    const lastInbound = { id: "incoming", at, text: "Hello", canReply: true, menuState };
    const data = { enabled: true, ready: true, lastInbound, outbound: null } as const;
    const html = render(initial, true, data);
    expect(html).toContain(label);
    expect(html).not.toContain("Responder por WhatsApp");
    expect(html).not.toContain("Envía otro texto");
    const delivered = render(initial, true, { ...data, outbound: { status: "delivered", at } });
    expect(delivered).toContain(label);
    expect(delivered).toContain("Entregada");
  });

  it("shows the simulated line and recent business activity with explicit demo wording", () => {
    const at = "2026-12-28T17:01:00.000Z";
    const html = render({
      ...initial, line: { phone: "+1 202 555 0147", displayName: "Café Central" },
      status: "demo-connected", lastCheckedAt: at, history: [{ at, action: "test", eventId: turn.id }],
    });
    for (const label of ["Demo conectada", "+1 202 555 0147", "Comprobar", "Desconectar", "Reconectar", "Prueba simulada · Turno creado"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Sin comprobar");
  });

  it("keeps line management independent of the module catalog", () => {
    const html = render({ ...initial, events: [] });
    expect(html).toContain("Conectar WhatsApp");
    expect(html).toContain("Activa Turnos o Pedidos");
    expect(html).not.toContain("Simular prueba");
  });

  it("does not expose controls for a disabled demo or an invalidated snapshot", () => {
    const disabled = render({ ...initial, demoAvailable: false });
    expect(disabled).toContain("WhatsApp Manager");
    const invalid = render(null);
    expect(invalid).toContain("Volver a cargar");
    for (const html of [disabled, invalid]) {
      expect(html).not.toContain("Conectar WhatsApp");
      expect(html).not.toContain("Simular prueba");
      expect(html).not.toContain('role="switch"');
    }
  });

  it("renders all placeholders once without interpreting placeholders or replacement patterns in the business name", () => {
    const sample = { ...turn, id: "order-ready" as const, text: "{{negocio}} · {{codigo}} / {{codigo}}" };
    expect(previewText(sample, "$& {{codigo}}")).toBe("$& {{codigo}} · P-1042 / P-1042");
  });
});
