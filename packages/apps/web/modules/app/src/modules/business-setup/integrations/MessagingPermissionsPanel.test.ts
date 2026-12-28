import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MessagingPermissionsPanel, PermissionLookup } from "./MessagingPermissionsPanel";
import type { MessagingPermissions, Revocation } from "./permissions";
import { useMessagingPermissions } from "./useMessagingPermissions";

vi.mock("./useMessagingPermissions", () => ({ useMessagingPermissions: vi.fn() }));

const props = { businessId: "example", dates: new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota" }) };
const at = "2026-12-28T17:01:00Z";
const data: MessagingPermissions = {
  senderLabel: "••• 0123", blocked: false, blockedAt: null, windowEndsAt: null,
  permissions: [
    { purpose: "turnos", status: "granted", at, source: "turnos-form" },
    { purpose: "pedidos", status: "unknown", at: null, source: null },
  ],
};

function render(result: MessagingPermissions | null, confirmation: Revocation | null = null) {
  vi.mocked(useMessagingPermissions).mockReturnValue({
    result, busy: null, error: null, notice: null, confirmation,
    lookup: vi.fn(), review: vi.fn(), confirm: vi.fn(), clear: vi.fn(),
  });
  return renderToStaticMarkup(createElement(PermissionLookup, props));
}

describe("messaging permissions controls", () => {
  it("starts collapsed and presents the data entry rules only when opened", () => {
    const collapsed = renderToStaticMarkup(createElement(MessagingPermissionsPanel, props));
    expect(collapsed).toContain("Permisos de mensajería");
    expect(collapsed).toContain('aria-expanded="false"');
    expect(collapsed).not.toContain("<input");
    const form = render(null);
    for (const description of ["Teléfono internacional", "Consultar permisos", "E.164", "24 horas", "plantilla aprobada",
      "BAJA", "STOP", 'type="tel"', 'autoComplete="off"']) expect(form).toContain(description);
    expect(form).not.toContain("Registrar baja total");
  });

  it("removes the phone input and allows revoking granted permissions only", () => {
    const html = render(data);
    for (const label of [data.senderLabel, "Ventana de respuesta cerrada", "Formulario de Turnos", "Revocar permiso de Turnos",
      "Nueva consulta", "Sin autorización registrada", "Registrar baja total"]) expect(html).toContain(label);
    expect(html).not.toContain("<input");
    expect(html).not.toContain("Revocar permiso de Pedidos");
    expect(html).not.toContain("Confirmar revocación");
    expect(render(data, "turnos")).toContain("Confirmar revocación");
    expect(render(data, "all")).toContain("Confirmar baja total");
  });

  it("shows when replies are available and hides all actions for a blocked contact", () => {
    const open = render({ ...data, windowEndsAt: new Date(Date.now() + 60_000).toISOString(), permissions: [] });
    expect(open).toContain("Ventana de respuesta abierta hasta");
    expect(open).toContain("Registrar baja total");
    const blocked = render({ ...data, blocked: true, blockedAt: at });
    expect(blocked).toContain("Envíos bloqueados");
    expect(blocked).not.toContain("Revocar permiso");
    expect(blocked).not.toContain("Registrar baja total");
    expect(blocked).not.toContain("Ventana de respuesta abierta");
  });
});
