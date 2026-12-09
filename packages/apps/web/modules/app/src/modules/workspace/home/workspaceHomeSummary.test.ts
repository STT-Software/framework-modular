import { describe, expect, it } from "vitest";
import type { Business } from "@/modules/businesses";
import { buildWorkspaceHomeSummary, extractFirstName } from "./workspaceHomeSummary";

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: overrides.id ?? "biz-1",
    name: overrides.name ?? "Café Necto",
    legalName: null,
    taxId: null,
    phone: null,
    address: null,
    supportEmail: null,
    website: null,
    category: "gastronomy",
    categoryOther: null,
    currency: "COP",
    timezone: "America/Bogota",
    modules: overrides.modules ?? ["pedidos", "reservas"],
    status: overrides.status ?? "active",
    boss: {
      name: "Camila Ruiz",
      email: "camila@necto.co",
      assignedAt: "2026-01-10T12:00:00.000Z",
    },
    summary: { hasActivity: false },
    createdAt: "2026-01-10T12:00:00.000Z",
    updatedAt: "2026-01-10T12:00:00.000Z",
  };
}

describe("workspaceHomeSummary · extractFirstName", () => {
  it("extracts and capitalizes the first alphabetic name token", () => {
    expect(extractFirstName("Ana García")).toBe("Ana");
    expect(extractFirstName("oscar")).toBe("Oscar");
    expect(extractFirstName("maría.lopez")).toBe("María");
    expect(extractFirstName("carlos_mendoza")).toBe("Carlos");
  });

  it("returns null for empty values, emails, or numeric identifiers", () => {
    expect(extractFirstName(undefined)).toBeNull();
    expect(extractFirstName("")).toBeNull();
    expect(extractFirstName("   ")).toBeNull();
    expect(extractFirstName("admin@necto.co")).toBeNull();
    expect(extractFirstName("12345")).toBeNull();
  });
});

describe("workspaceHomeSummary · buildWorkspaceHomeSummary", () => {
  it("builds the empty-workspace onboarding state when there are no businesses", () => {
    const summary = buildWorkspaceHomeSummary([], 0, 0, true);

    expect(summary.totalBusinesses).toBe(0);
    expect(summary.hasBusinesses).toBe(false);
    expect(summary.completedSteps).toBe(0);
    expect(summary.primaryBusiness).toBeNull();
    expect(summary.headerStatusLabel).toBe("Primeros pasos");
    expect(summary.modulesDestination).toEqual({ kind: "new" });
    expect(summary.readiness.tone).toBe("pending");
    expect(summary.readiness.title).toContain("primer negocio");
  });

  it("routes single active business directly to its module editor and completes all 3 steps", () => {
    const biz = makeBusiness({ id: "biz-42", status: "active", modules: ["pedidos", "inventario"] });
    const summary = buildWorkspaceHomeSummary([biz], 1, 1, true);

    expect(summary.totalBusinesses).toBe(1);
    expect(summary.activeCount).toBe(1);
    expect(summary.pausedCount).toBe(0);
    expect(summary.uniqueModuleCount).toBe(2);
    expect(summary.completedSteps).toBe(3);
    expect(summary.primaryBusiness?.id).toBe("biz-42");
    expect(summary.headerStatusLabel).toBe("1 negocio");
    expect(summary.modulesDestination).toEqual({ kind: "edit", businessId: "biz-42" });
    expect(summary.readiness.tone).toBe("active");
    expect(summary.readiness.title).toBe("Operando con 1 negocio activo");
  });

  it("aggregates active/paused businesses, deduplicates modules, and points to directory when >1 business", () => {
    const paused = makeBusiness({ id: "biz-1", status: "paused", modules: ["pedidos", "turnos"] });
    const active = makeBusiness({ id: "biz-2", status: "active", modules: ["pedidos", "reservas"] });
    const summary = buildWorkspaceHomeSummary([paused, active], 2, 2, true);

    expect(summary.totalBusinesses).toBe(2);
    expect(summary.activeCount).toBe(1);
    expect(summary.pausedCount).toBe(1);
    expect(summary.uniqueModuleCount).toBe(3);
    expect(summary.primaryBusiness?.id).toBe("biz-2");
    expect(summary.headerStatusLabel).toBe("2 negocios");
    expect(summary.modulesDestination).toEqual({ kind: "directory" });
    expect(summary.readiness.tone).toBe("active");
    expect(summary.readiness.subtitle).toContain("1 en pausa");
  });

  it("shows paused readiness message when all loaded businesses are paused", () => {
    const paused = makeBusiness({ id: "biz-9", status: "paused", modules: ["turnos"] });
    const summary = buildWorkspaceHomeSummary([paused], 1, 1, true);

    expect(summary.completedSteps).toBe(2);
    expect(summary.primaryBusiness?.id).toBe("biz-9");
    expect(summary.readiness.tone).toBe("pending");
    expect(summary.readiness.title).toBe("Tienes 1 negocio en pausa");
  });

  it("avoids falsely claiming paused businesses while the portfolio slice is still loading", () => {
    const summary = buildWorkspaceHomeSummary([], 3, 0, false);

    expect(summary.totalBusinesses).toBe(3);
    expect(summary.readiness.tone).toBe("pending");
    expect(summary.readiness.title).toBe("Tienes 3 negocios registrados");
  });
});
