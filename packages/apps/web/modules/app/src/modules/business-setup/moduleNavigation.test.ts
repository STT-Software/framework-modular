import { describe, expect, it } from "vitest";
import { isConfigurableModule, moduleConfigurationPath } from "./moduleNavigation";

describe("module configuration from the business directory", () => {
  it("only offers configuration for the two available modules", () => {
    const assigned = ["reservas", "turnos", "agendamiento", "referidos", "inventario", "pedidos"];
    expect(assigned.filter(isConfigurableModule)).toEqual(["turnos", "pedidos"]);
  });

  it("opens pending Turnos without forcing a step so it can resume saved progress (T05)", () => {
    expect(moduleConfigurationPath("cafe", "turnos", false)).toBe("/business/turnos/cafe");
  });

  it("still opens review for a configured module", () => {
    for (const id of ["turnos", "pedidos", "agendamiento"] as const) {
      expect(moduleConfigurationPath("cafe", id, true)).toBe(`/business/${id}/cafe/review`);
    }
  });

  it("keeps the existing entry routes for other pending modules", () => {
    expect(moduleConfigurationPath("cafe", "pedidos", false)).toBe("/business/pedidos/cafe/profile");
    expect(moduleConfigurationPath("cafe", "agendamiento", false)).toBe("/business/agendamiento/cafe");
  });
});
