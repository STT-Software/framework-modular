import { describe, expect, it } from "vitest";
import { resolveSetupStep, turnosSetupPath } from "./setupNavigation";
import { TURNOS_STEPS } from "./types";

describe("Turnos setup navigation", () => {
  it("resumes rules after signing in again without a step in the URL (T05)", () => {
    const step = resolveSetupStep(undefined, "rules");
    expect(turnosSetupPath("cafe", step)).toBe("/business/turnos/cafe/rules");
  });

  it("starts a fresh setup at the service profile", () => {
    expect(resolveSetupStep(undefined, null)).toBe("profile");
  });

  it.each(TURNOS_STEPS)("keeps an explicit link to %s even if a different step was saved", step => {
    expect(resolveSetupStep(step, step === "rules" ? "queues" : "rules")).toBe(step);
  });

  it("ignores an unknown route segment without discarding progress", () => {
    expect(resolveSetupStep("unknown", "queues")).toBe("queues");
  });
});
