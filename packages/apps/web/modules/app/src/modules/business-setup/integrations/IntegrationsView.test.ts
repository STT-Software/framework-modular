import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import IntegrationsView from "./IntegrationsView";
import { previewText } from "./MessagePreview";
import { useWhatsAppSettings } from "./useWhatsAppSettings";
import type { WhatsAppEvent, WhatsAppSettings } from "./whatsapp";

vi.mock("./useWhatsAppSettings", () => ({ useWhatsAppSettings: vi.fn() }));

const turn: WhatsAppEvent = {
  id: "turn-created", templateName: "turno_creado", enabled: true,
  text: "Turno {{codigo}} de {{negocio}}",
};
const initial: WhatsAppSettings = {
  businessId: "cafe", businessName: "Café Central", mode: "demo", demoAvailable: true,
  version: 0, line: null, status: "disconnected", lastCheckedAt: null, events: [turn], history: [],
};

function render(settings: WhatsAppSettings | null, whatsApp = true) {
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
  it("links to the business-specific integration without initiating a connection", () => {
    const html = render(initial, false);
    expect(html).toContain('href="/business/setup/cafe/integrations/whatsapp"');
    expect(html).toContain("Sin conexión");
    expect(html).not.toContain('role="switch"');
  });

  it("allows a Turnos-only business to prepare notices without connecting or activating Pedidos", () => {
    const html = render(initial);
    expect(html).toContain('href="/business/setup/cafe/integrations"');
    expect(html).toContain("Modo de prueba");
    expect(html).toContain("Conectar WhatsApp");
    expect(html).toContain("Turno T-024 de Café Central");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Editar plantilla de Turno creado");
    expect(html).not.toContain("Pedido");
    expect(html).not.toContain("Desconectar");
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
