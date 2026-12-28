import { describe, expect, it } from "vitest";
import { OnboardingError } from "./api/onboardingApi";
import {
  isPhoneInUseError,
  PHONE_IN_USE_MESSAGE,
  serviceErrorMessage,
} from "./serviceErrors";

describe("errores del servicio por código", () => {
  it("phone-in-use", () => {
    const error = new OnboardingError("conflict", 409, "Phone number already in use", "phone-in-use");
    expect(isPhoneInUseError(error)).toBe(true);
    expect(serviceErrorMessage(error)).toBe(PHONE_IN_USE_MESSAGE);
  });

  it("does not send owners back to a phone step on an unknown conflict", () => {
    const error = new OnboardingError("conflict", 409, "Unknown conflict", "unexpected-conflict");
    expect(isPhoneInUseError(error)).toBe(false);
    expect(serviceErrorMessage(error)).not.toMatch(/teléfono|número/i);
  });

  it("un 409 sin código (servicio anterior) sigue siendo número en uso", () => {
    expect(isPhoneInUseError(new OnboardingError("conflict", 409, "Phone number already in use"))).toBe(true);
  });

  it("sin código decide por el tipo", () => {
    expect(serviceErrorMessage(new OnboardingError("network", null, "offline"))).toMatch(/conexión/);
  });
});
