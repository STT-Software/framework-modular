import { describe, expect, it } from "vitest";
import { OnboardingError, type Profile } from "./api/onboardingApi";
import { nextOnboardingPath, resolveWelcomeMode, welcomeMode } from "./flow";
import { onboardingModule } from "./index";
import { AFTER_ONBOARDING_PATH, SOURCE_STEP_PATH } from "./paths";

const profile = (overrides: Partial<Profile> = {}): Profile => ({
  phone: null,
  sources: [],
  sourceOther: null,
  completed: false,
  introSeen: false,
  ...overrides,
});

describe("nextOnboardingPath", () => {
  it("lleva al workspace si el perfil está completo", () => {
    expect(nextOnboardingPath(profile({ phone: "+573001234567", completed: true }))).toBe(AFTER_ONBOARDING_PATH);
  });

  it("opens the workspace with no personal phone or survey response", () => {
    expect(nextOnboardingPath(profile({ completed: true }))).toBe(AFTER_ONBOARDING_PATH);
  });

  it("resumes the survey for existing owners who already added a phone", () => {
    expect(nextOnboardingPath(profile({ phone: "+573001234567" }))).toBe(SOURCE_STEP_PATH);
  });

  it("takes new accounts straight to the optional survey regardless of their phone or sources", () => {
    expect(nextOnboardingPath(profile())).toBe(SOURCE_STEP_PATH);
    expect(nextOnboardingPath(profile({ sources: ["instagram"] }))).toBe(SOURCE_STEP_PATH);
  });

  it("keeps legacy phone links protected and redirects them to the same survey", () => {
    expect(onboardingModule.requiresSuperAdmin).toBe(true);
    expect(onboardingModule.routes.find((route) => route.path === "/welcome/phone")).toEqual({
      path: "/welcome/phone",
      redirectTo: SOURCE_STEP_PATH,
    });
  });
});

describe("decisión de /welcome", () => {
  it("muestra la intro solo a quien no la vio ni completó el perfil", () => {
    expect(welcomeMode(profile())).toBe("intro");
    expect(welcomeMode(profile({ introSeen: true }))).toBe("loader");
    expect(welcomeMode(profile({ completed: true }))).toBe("loader");
  });

  it("sin perfil (la consulta falló) va a la pantalla de carga", () => {
    expect(welcomeMode(null)).toBe("loader");
  });

  it("decide con el perfil que trae la consulta", async () => {
    await expect(resolveWelcomeMode(async () => profile())).resolves.toBe("intro");
    await expect(resolveWelcomeMode(async () => profile({ introSeen: true }))).resolves.toBe("loader");
  });

  it("un error del servicio nunca muestra la intro", async () => {
    await expect(
      resolveWelcomeMode(() => Promise.reject(new OnboardingError("network", null, "offline"))),
    ).resolves.toBe("loader");
  });
});
