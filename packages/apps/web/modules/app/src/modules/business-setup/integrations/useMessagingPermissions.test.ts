import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAccessStore, businessAccessApi } from "@/modules/business-access";
import { createMessagingPermissionsStore } from "./useMessagingPermissions";

const grant = {
  accessToken: "admin-token", expiresInSeconds: 300, admin: { email: "admin@example.test", remember: true },
  accesses: [], businesses: [],
};
const phone = "+12025550123";
const at = "2026-12-28T17:01:00Z";
const granted = { purpose: "turnos", status: "granted", at, source: "turnos-form" };
const snapshot = {
  senderLabel: "••• 0123", blocked: false, blockedAt: null, windowEndsAt: at,
  permissions: [granted, { purpose: "pedidos", status: "unknown", at: null, source: null }],
};
const endpoint = "/business-setup/businesses/caf%C3%A9%2Funo/integrations/whatsapp/permissions";
const http = vi.fn<typeof fetch>();
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

function open() {
  const store = createMessagingPermissionsStore("café/uno");
  const close = store.subscribe(() => {});
  return { store, close };
}

describe("WhatsApp messaging permissions", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", http.mockReset());
    vi.spyOn(businessAccessApi, "refresh").mockResolvedValue(grant);
    await adminAccessStore.continueWithSession();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("only looks up a valid number on request and never puts it in the URL or returned view", async () => {
    const { store, close } = open();
    for (const number of ["", "12025550123", "+00000000000", "+123", "+1 202 555 0123", "+1234567890123456"]) {
      await store.lookup(number);
    }
    expect(http).not.toHaveBeenCalled();
    http.mockResolvedValueOnce(response({ ...snapshot, senderLabel: phone, extra: phone }));
    await Promise.all([store.lookup(phone), store.lookup(phone)]);
    expect(http).toHaveBeenCalledTimes(1);
    expect(http).toHaveBeenCalledWith(expect.stringContaining(endpoint + "/lookup"), expect.objectContaining({
      method: "POST", credentials: "include", body: JSON.stringify({ phone }),
      headers: { Authorization: "Bearer admin-token", "Content-Type": "application/json" },
    }));
    expect(http.mock.calls[0][0]).not.toContain("12025550123");
    expect(store.getSnapshot().result).toEqual(snapshot);
    expect(JSON.stringify(store.getSnapshot())).not.toContain(phone);
    close();
    expect(store.getSnapshot().result).toBeNull();
  });

  it("restricts confirmation to granted purposes, allows cancellation and applies the returned state once", async () => {
    const { store, close } = open();
    http.mockResolvedValueOnce(response(snapshot));
    await store.lookup(phone);
    store.review("pedidos");
    expect(store.getSnapshot().confirmation).toBeNull();
    await store.confirm();
    store.review("turnos");
    expect(store.getSnapshot().confirmation).toBe("turnos");
    store.review(null);
    await store.confirm();
    expect(http).toHaveBeenCalledTimes(1);
    const revoked = { ...snapshot, permissions: [{ ...granted, status: "revoked", source: "admin" }] };
    http.mockResolvedValueOnce(response(revoked));
    store.review("turnos");
    await Promise.all([store.confirm(), store.confirm()]);
    store.review("turnos");
    await store.confirm();
    expect(http).toHaveBeenCalledTimes(2);
    expect(http).toHaveBeenLastCalledWith(expect.stringContaining(endpoint + "/revoke"), expect.objectContaining({
      method: "POST", credentials: "include", body: JSON.stringify({ phone, purpose: "turnos" }),
    }));
    expect(store.getSnapshot()).toMatchObject({ confirmation: null, result: revoked, notice: "Permiso de Turnos revocado." });
    close();
  });

  it("can block a number without prior purpose grants and never sends another command once blocked", async () => {
    const { store, close } = open();
    const empty = { ...snapshot, permissions: [] };
    http.mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response({ ...empty, blocked: true, blockedAt: at }));
    await store.lookup(phone);
    store.review("all");
    await store.confirm();
    expect(http.mock.calls[1][1]?.body).toBe(JSON.stringify({ phone, purpose: "all" }));
    expect(store.getSnapshot()).toMatchObject({ result: { blocked: true, windowEndsAt: null }, notice: "Baja total registrada." });
    store.review("all");
    await store.confirm();
    expect(http).toHaveBeenCalledTimes(2);
    close();
  });

  it("ignores late results after changing the lookup and uses only the new contact for revocation", async () => {
    const { store, close } = open();
    let resolve!: (value: Response) => void;
    http.mockReturnValueOnce(new Promise<Response>((done) => { resolve = done; }));
    const old = store.lookup(phone);
    store.clear();
    const newer = { ...snapshot, senderLabel: "••• 0124" };
    http.mockResolvedValueOnce(response(newer));
    await store.lookup("+12025550124");
    resolve(response(snapshot));
    await old;
    expect(store.getSnapshot().result).toEqual(newer);
    http.mockResolvedValueOnce(response({ ...newer, blocked: true, blockedAt: at }));
    store.review("all");
    await store.confirm();
    expect(http.mock.calls[2][1]?.body).toBe(JSON.stringify({ phone: "+12025550124", purpose: "all" }));
    store.clear();
    await store.confirm();
    expect(http).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().result).toBeNull();
    close();
  });

  it.each([403, 409, 500, "unconfirmed", "network"])("clears sensitive data after a failed revocation (%s)", async (failure) => {
    const { store, close } = open();
    http.mockResolvedValueOnce(response(snapshot));
    await store.lookup(phone);
    store.review("turnos");
    if (failure === "network") http.mockRejectedValueOnce(new TypeError(phone));
    else if (failure === "unconfirmed") http.mockResolvedValueOnce(response(snapshot));
    else http.mockResolvedValueOnce(response({ message: phone }, Number(failure)));
    await store.confirm();
    await store.confirm();
    expect(http).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot()).toMatchObject({ result: null, confirmation: null, notice: null, error: expect.any(String) });
    expect(JSON.stringify(store.getSnapshot())).not.toContain(phone);
    close();
  });

  it.each([
    { blocked: "false" }, { windowEndsAt: "invalid" }, { permissions: [granted, granted] },
    { permissions: [{ ...granted, status: "enabled" }] }, { permissions: [{ ...granted, source: "unknown" }] },
  ])("rejects malformed contact snapshots (%j)", async (overrides) => {
    const { store, close } = open();
    http.mockResolvedValueOnce(response({ ...snapshot, ...overrides }));
    await store.lookup(phone);
    expect(store.getSnapshot()).toMatchObject({ result: null, error: expect.any(String) });
    close();
  });

  it("does not replay a command after closing the panel during session renewal", async () => {
    const { store, close } = open();
    http.mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response({}, 401));
    await store.lookup(phone);
    store.review("all");
    vi.mocked(businessAccessApi.refresh).mockImplementationOnce(async () => {
      close();
      return grant;
    });
    await store.confirm();
    expect(http).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot()).toMatchObject({ result: null, confirmation: null, error: null });
  });
});
