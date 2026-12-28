import { afterEach, describe, expect, it, vi } from "vitest";
import { superAdminAuthApi, SuperAdminAuthError } from "./superAdminAuthApi";

function respondWith(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })),
  );
}

async function failure(promise: Promise<unknown>): Promise<SuperAdminAuthError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof SuperAdminAuthError) return error;
    throw error;
  }
  throw new Error("expected the request to fail");
}

const verify = () => superAdminAuthApi.verifyRegistration({ registrationId: "a".repeat(24), code: "123456" });

describe("superAdminAuthApi registration code", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requests email verification with only the account credentials and terms acceptance", async () => {
    const pending = {
      registrationId: "a".repeat(24),
      email: "ana@correo.com",
      expiresAt: "2026-01-01T00:10:00.000Z",
      resendAvailableAt: "2026-01-01T00:01:00.000Z",
    };
    respondWith(202, pending);
    const account = { username: "ana", email: pending.email, password: "password", acceptTerms: true };
    const legacyForm = { ...account, identityDocumentType: "CC", identityDocument: "12345", phone: "1234567" };
    await expect(superAdminAuthApi.register(legacyForm)).resolves.toEqual(pending);
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/super\/register$/);
    expect(JSON.parse(String(init?.body))).toEqual(account);
  });

  it.each([
    [400, "invalid-code", "invalid-code"],
    [400, "code-expired", "code-expired"],
    [429, "too-many-attempts", "too-many-attempts"],
    [429, "resend-too-soon", "resend-too-soon"],
  ] as const)("maps %i with code %s to kind %s", async (status, code, kind) => {
    respondWith(status, { message: "x", error: "x", statusCode: status, code });
    expect((await failure(verify())).kind).toBe(kind);
  });

  it("falls back to the status when there is no code", async () => {
    respondWith(429, { message: "ThrottlerException", statusCode: 429 });
    expect((await failure(verify())).kind).toBe("rate-limited");

    respondWith(409, { message: "A super admin with that email already exists", statusCode: 409 });
    const conflict = await failure(verify());
    expect(conflict.kind).toBe("conflict");
    expect(conflict.field).toBe("email");
  });

  it("sends the registration id to resend", async () => {
    respondWith(202, {});
    await superAdminAuthApi.resendRegistrationCode("b".repeat(24));
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/super\/register\/resend$/);
    expect(JSON.parse(String(init?.body))).toEqual({ registrationId: "b".repeat(24) });
  });
});

describe("superAdminAuthApi password recovery", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requests recovery with just the email and receives no account id", async () => {
    const receipt = { expiresInSeconds: 600, resendCooldownSeconds: 60 };
    const input = { email: "owner@example.test" };
    respondWith(202, receipt);
    await expect(superAdminAuthApi.requestPasswordReset(input)).resolves.toEqual(receipt);
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/super\/password-reset\/request$/),
      expect.objectContaining({ method: "POST", body: JSON.stringify(input) }));
  });

  it("confirms the code without starting a session and maps the uniform failure", async () => {
    const input = { email: "owner@example.test", code: "001234", newPassword: "password" };
    respondWith(200, { updated: true });
    await expect(superAdminAuthApi.confirmPasswordReset(input)).resolves.toEqual({ updated: true });
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/super\/password-reset\/confirm$/),
      expect.objectContaining({ method: "POST", body: JSON.stringify(input) }));
    respondWith(400, { code: "invalid-code" });
    expect((await failure(superAdminAuthApi.confirmPasswordReset(input))).kind).toBe("invalid-code");
  });

  const confirm = () => superAdminAuthApi.confirmPasswordReset({
    email: "owner@example.test", code: "001234", newPassword: "new-password",
  });

  it.each([
    [new TypeError("offline"), "network"],
    [new DOMException("request aborted", "AbortError"), "timeout"],
  ] as const)("classifies a failed confirmation (%s) as %s", async (error, kind) => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(error));
    expect(await failure(confirm())).toMatchObject({ kind, status: null });
  });

  it.each([
    [400, {}, "validation"],
    [422, {}, "validation"],
    [429, {}, "rate-limited"],
    [500, {}, "server"],
    [503, { code: "invalid-code" }, "server"],
  ] as const)("maps HTTP %i on confirmation", async (status, body, kind) => {
    respondWith(status, body);
    expect(await failure(confirm())).toMatchObject({ kind, status });
  });

  it("does not report success when the response body is missing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    expect((await failure(confirm())).kind).toBe("server");
  });

  it("retains the server retry time", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 429, headers: { "Retry-After": "23" } })));
    const error = await failure(superAdminAuthApi.requestPasswordReset({ email: "owner@example.test" }));
    expect(error).toMatchObject({ kind: "rate-limited", retryAfterSeconds: 23 });
  });
});
