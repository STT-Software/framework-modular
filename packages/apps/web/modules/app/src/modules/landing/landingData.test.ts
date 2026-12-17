import { scenes } from "./scenes";
import { demoModules } from "./previewData";
import { describe, expect, it } from "vitest";
import { getTabIndex, initialLandingStep, landingNavigation, landingStepProgress, landingSteps } from "./landingData";

describe("landing navigation", () => {
  it("links each scene to a different existing product view", () => {
    expect(scenes[0].id).toBe("dashboard");
    expect(new Set(scenes.map(scene => scene.id)).size).toBe(scenes.length);
    for (const scene of scenes) {
      if (scene.id !== "dashboard") expect(demoModules[scene.id]).toBeDefined();
    }
  });

  it("keeps the main sections in public navigation order", () => {
    expect(landingNavigation.map(item => item.target)).toEqual(["necto", "modulos", "beneficios", "como-funciona", "planes"]);
  });

  it("supports wrapping and endpoints in the platform tab list", () => {
    expect(getTabIndex("ArrowRight", 6, 7)).toBe(0);
    expect(getTabIndex("ArrowLeft", 0, 7)).toBe(6);
    expect(getTabIndex("Home", 3, 7)).toBe(0);
    expect(getTabIndex("End", 3, 7)).toBe(6);
    expect(getTabIndex("Tab", 3, 7)).toBeUndefined();
  });
});

describe("operation steps", () => {
  it("opens on the fourth step and updates progress for each step", () => {
    expect(landingSteps[initialLandingStep].title).toBe("Mejoras con visibilidad");
    expect(landingSteps.map((_, index) => landingStepProgress(index))).toEqual([25, 50, 75, 100]);
  });
});
