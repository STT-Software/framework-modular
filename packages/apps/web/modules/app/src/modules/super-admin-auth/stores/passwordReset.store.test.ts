import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { superAdminAuthApi, SuperAdminAuthError } from "../api/superAdminAuthApi";
import { PasswordResetStore } from "./passwordReset.store";

const email = "owner@example.test";
const receipt = { expiresInSeconds: 600, resendCooldownSeconds: 60 };

describe("password recovery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(superAdminAuthApi, "requestPasswordReset").mockResolvedValue(receipt);
    vi.spyOn(superAdminAuthApi, "confirmPasswordReset").mockResolvedValue({ updated: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("validates email, prevents double sends and observes the server cooldown", async () => {
    const store = new PasswordResetStore();
    store.setEmail("bad");
    await store.send();
    expect(store.emailError).toBeTruthy();
    expect(superAdminAuthApi.requestPasswordReset).not.toHaveBeenCalled();
    store.setEmail(" Owner@Example.Test ");
    await Promise.all([store.send(), store.send()]);
    expect(store.step).toBe("confirm");
    expect(superAdminAuthApi.requestPasswordReset).toHaveBeenCalledWith({ email });
    store.setCode(" 001 234 ");
    expect(store.code).toBe("001234");
    vi.advanceTimersByTime(59_999);
    await store.send();
    expect(superAdminAuthApi.requestPasswordReset).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await store.send();
    expect(superAdminAuthApi.requestPasswordReset).toHaveBeenCalledTimes(2);
    expect(store.code).toBe("");
  });

  it("checks all fields, confirms once and clears secrets on success", async () => {
    const store = new PasswordResetStore();
    store.setEmail(email);
    await store.send();
    store.setCode("0001");
    store.setPassword("short");
    await store.confirm();
    expect(store.codeError).toBeTruthy();
    expect(store.passwordError).toBeTruthy();
    store.setCode("001 234");
    store.setPassword("new-password");
    store.setConfirmation("mismatch");
    await store.confirm();
    expect(store.confirmationError).toBeTruthy();
    expect(superAdminAuthApi.confirmPasswordReset).not.toHaveBeenCalled();
    store.setConfirmation("new-password");
    await Promise.all([store.confirm(), store.confirm()]);
    expect(superAdminAuthApi.confirmPasswordReset).toHaveBeenCalledTimes(1);
    expect(superAdminAuthApi.confirmPasswordReset).toHaveBeenCalledWith({ email, code: "001234", newPassword: "new-password" });
    expect(store.step).toBe("success");
    expect([store.code, store.password, store.confirmation]).toEqual(["", "", ""]);
  });

  it("respects retry-after and keeps a rejected code on the confirmation step", async () => {
    vi.mocked(superAdminAuthApi.requestPasswordReset).mockRejectedValueOnce(
      new SuperAdminAuthError("rate-limited", 429, "wait", undefined, 15),
    );
    const store = new PasswordResetStore();
    store.setEmail(email);
    await store.send();
    await store.send();
    expect(store.step).toBe("request");
    vi.advanceTimersByTime(15_000);
    await store.send();
    store.setCode("001123");
    store.setPassword("password");
    store.setConfirmation("password");
    vi.mocked(superAdminAuthApi.confirmPasswordReset).mockRejectedValueOnce(new SuperAdminAuthError("invalid-code", 400, "invalid"));
    await store.confirm();
    expect(store.step).toBe("confirm");
    expect(store.error).toContain("no es válido");
    store.changeEmail();
    expect(store.step).toBe("request");
    expect(store.password).toBe("");
    expect(store.code).toBe("");
  });
});
