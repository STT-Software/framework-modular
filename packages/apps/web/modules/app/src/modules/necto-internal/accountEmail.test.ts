import { afterEach, expect, it, vi } from "vitest";
import { accountEmailProblem, verificationState } from "./accountEmail";
import { internalApi, InternalApiError, type PendingEmail } from "./internalApi";

afterEach(() => { vi.unstubAllGlobals(); });

const body = { newEmail: "new@example.test", reason: "Verificación de identidad", operationId: "first" };
const pending: PendingEmail = {
  ...body, previousEmail: "old@example.test", requestedByUsername: "support",
  requestedAt: new Date(0).toISOString(), resendAt: new Date(60_000).toISOString(),
  expiresAt: new Date(900_000).toISOString(), attemptsLeft: 5,
};

it("requests, resends with a new operation and confirms only the current verification", async () => {
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json({ pendingEmail: pending }, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ pendingEmail: { ...pending, operationId: "second" } }))
    .mockResolvedValueOnce(Response.json({ pendingEmail: null }));
  vi.stubGlobal("fetch", send);
  const first = await internalApi.requestAccountEmail("staff", "case/a", body);
  expect(first.pendingEmail?.operationId).toBe("first");
  const resend = { ...body, operationId: "second" };
  const next = await internalApi.requestAccountEmail("staff", "case/a", resend);
  const confirmation = { code: "001234", operationId: next.pendingEmail!.operationId };
  expect((await internalApi.confirmAccountEmail("staff", "case/a", confirmation)).pendingEmail).toBeNull();
  [body, resend, confirmation].forEach((payload, index) => {
    const path = index === 2 ? "confirm" : "request";
    expect(send.mock.calls[index][0]).toMatch(`/cases/case%2Fa/account-email-change/${path}`);
    expect(send.mock.calls[index][1]).toMatchObject({
      method: "POST", cache: "no-store", body: JSON.stringify(payload), headers: { Authorization: "Bearer staff" },
    });
  });
});

it("derives cooldown, expiry and lockout from the restored pending request", () => {
  expect(verificationState(pending, 59_999)).toMatchObject({ resendIn: 1, canConfirm: true });
  expect(verificationState(pending, 60_000).resendIn).toBe(0);
  expect(verificationState(pending, 900_000).canConfirm).toBe(false);
  expect(verificationState({ ...pending, attemptsLeft: 0 }, 100).canConfirm).toBe(false);
});

it.each([
  [400, "account-email-same", "diferente"],
  [409, "account-email-taken", "en uso"],
  [400, "email-code-invalid", "incorrecto"],
  [409, "account-email-changed", "cambió"],
  [429, "email-resend-too-soon", "Espera"],
] as const)("reports %i %s to staff", async (status, code, message) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code }, { status })));
  const operation = code === "email-code-invalid" || code === "account-email-changed"
    ? internalApi.confirmAccountEmail(null, "case", { code: "123456", operationId: body.operationId })
    : internalApi.requestAccountEmail(null, "case", body);
  await expect(operation).rejects.toMatchObject({ status, code });
  expect(accountEmailProblem(new InternalApiError(status, code))).toContain(message);
});
