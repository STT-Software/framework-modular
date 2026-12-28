import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { Business } from "@/modules/businesses";
import { whatsAppSetupPath } from "@/modules/business-setup/public";
import { BusinessCreated } from "./BusinessCreated";

vi.mock("@/modules/super-admin-auth", () => ({
  superAdminSessionStore: { accessToken: "owner", superAdmin: { email: "owner@example.test" } },
}));
vi.mock("@/modules/business-access/public", () => ({ adminAccessStore: { enteringOwnerBusinessId: null } }));
vi.mock("./WorkspaceDetailContext", () => ({ useWorkspaceDetail: () => ({ openBusinessDetail: vi.fn() }) }));

function confirmation(email: string) {
  const business: Business = {
    id: "cafe", name: "Café Central", status: "active", modules: ["turnos"],
    boss: { name: "Andrea", email, assignedAt: "2026-12-28" },
    category: "gastronomy", categoryOther: null, timezone: "America/Bogota", currency: "COP",
    phone: "+573001112233", supportEmail: null, website: null, address: null, legalName: null, taxId: null,
    summary: { hasActivity: false }, createdAt: "2026-12-28", updatedAt: "2026-12-28",
  };
  return renderToStaticMarkup(createElement(StaticRouter, {
    location: "/workspace/businesses/new",
    children: createElement(BusinessCreated, { business, onSkip: vi.fn() }),
  }));
}

describe("optional WhatsApp setup after creating a business", () => {
  it("offers the integration and normal setup for a Turnos-only owner without using the contact as a line", () => {
    const html = confirmation("owner@example.test");
    expect(html).toContain("Conectar WhatsApp");
    expect(html).toContain("Ahora no");
    expect(html).toContain("Configurar negocio ahora");
    expect(html).not.toContain("+573001112233");
    expect(whatsAppSetupPath("cafe")).toBe("/business/setup/cafe/integrations/whatsapp");
  });

  it("explains the assignment without giving delegated administrators' privileges to the owner", () => {
    const html = confirmation("delegate@example.test");
    expect(html).toContain("Andrea administrará este negocio");
    expect(html).toContain("Conectar WhatsApp");
    expect(html).toContain("Ahora no");
    expect(html).not.toContain("Configurar negocio ahora");
    expect(html).not.toContain("delegate@example.test");
  });
});
