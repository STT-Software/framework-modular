import { describe, expect, it } from "vitest";
import { dashboardNavigation } from "./dashboardNavigation";

describe("business dashboard navigation", () => {
  it.each([false, true])("links admins to their business settings on both dashboard views (modules = %s)", (modulesView) => {
    const items = dashboardNavigation("sede norte", modulesView, true);
    expect(items.find((item) => item.current)?.label).toBe(modulesView ? "Mis módulos" : "Resumen");
    expect(items.filter((item) => item.railShortcut)).toMatchObject([{
      label: "Integraciones",
      group: "Configuración",
      to: "/business/setup/sede%20norte/integrations",
    }]);
  });

  it("hides the settings shortcut without administrator access", () => {
    const items = dashboardNavigation("sede", false, false);
    expect(items.some((item) => item.to.includes("/integrations") || item.railShortcut)).toBe(false);
  });
});
