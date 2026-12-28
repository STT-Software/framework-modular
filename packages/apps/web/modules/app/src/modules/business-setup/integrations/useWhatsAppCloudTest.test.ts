import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAccessStore, businessAccessApi } from "@/modules/business-access";
import { createCloudTestStore } from "./useWhatsAppCloudTest";

const at = "2026-12-28T17:01:00.000Z";
const lastInbound = { id: "test-inbound", text: "Hello!", at, canReply: true };
const eligible = { enabled: true, ready: true, lastInbound, outbound: null };
const queued = { ...eligible, outbound: { status: "queued", at } };
const http = vi.fn<typeof fetch>();
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

async function open(data: unknown = eligible) {
  const store = createCloudTestStore("café/uno");
  http.mockResolvedValueOnce(response(data));
  const close = store.subscribe(() => {});
  await vi.waitFor(() => expect(store.getSnapshot().pending).toBeNull(), { interval: 1 });
  return { store, close };
}

describe("WhatsApp Cloud API test", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", http.mockReset());
    vi.spyOn(businessAccessApi, "refresh").mockResolvedValue({
      accessToken: "admin-token", expiresInSeconds: 300, admin: { email: "admin@example.test", remember: true },
      accesses: [], businesses: [],
    });
    await adminAccessStore.continueWithSession();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reads on open, submits only the visible inbound ID on demand, and checks delivery by GET", async () => {
    const { store, close } = await open();
    const endpoint = expect.stringMatching(/\/business-setup\/businesses\/caf%C3%A9%2Funo\/integrations\/whatsapp\/cloud-test$/);
    expect(http).toHaveBeenCalledTimes(1);
    expect(http).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "GET", credentials: "include", headers: { Authorization: "Bearer admin-token" },
    }));
    await store.reply("another-message");
    expect(http).toHaveBeenCalledTimes(1);
    http.mockResolvedValueOnce(response(queued));
    const pending = store.reply(lastInbound.id);
    expect(store.getSnapshot().pending).toBe("reply");
    await Promise.all([store.reply(lastInbound.id), store.refresh(), pending]);
    await store.reply(lastInbound.id);
    expect(http).toHaveBeenCalledTimes(2);
    expect(http).toHaveBeenLastCalledWith(endpoint, expect.objectContaining({
      method: "POST", credentials: "include", body: JSON.stringify({ id: lastInbound.id }),
      headers: { Authorization: "Bearer admin-token", "Content-Type": "application/json" },
    }));
    expect(store.getSnapshot().data).toEqual(queued);
    const delivered = { ...eligible, outbound: { status: "delivered", at } };
    http.mockResolvedValueOnce(response(delivered));
    await store.refresh();
    expect(http.mock.calls[2][1]?.method).toBe("GET");
    expect(store.getSnapshot().data).toEqual(delivered);
    close();
    expect(store.getSnapshot().data).toBeNull();
  });

  it.each([
    { enabled: false }, { ...eligible, ready: false }, { ...eligible, lastInbound: null },
    { ...eligible, lastInbound: { ...lastInbound, canReply: false } },
    { ...eligible, lastInbound: { ...lastInbound, menuState: "turnos" } },
    { ...eligible, lastInbound: { ...lastInbound, menuState: "opted-out" } },
    { ...eligible, outbound: { status: "failed", at } }, { ...eligible, outbound: { status: "uncertain", at } },
  ])("blocks replies when the server does not offer one (%j)", async (data) => {
    const { store, close } = await open(data);
    expect(store.getSnapshot().data).toEqual(data);
    await store.reply(lastInbound.id);
    expect(http).toHaveBeenCalledTimes(1);
    close();
  });

  it.each([
    { ...eligible, lastInbound: { ...lastInbound, at: "bad" } },
    { ...eligible, lastInbound: { ...lastInbound, canReply: "false" } },
    { ...eligible, lastInbound: { ...lastInbound, menuState: "idle" } },
    { ...eligible, lastInbound: { ...lastInbound, menuState: "unknown" } },
    { ...eligible, outbound: { status: "unknown", at } },
  ])("discards malformed responses (%j)", async (data) => {
    const { store, close } = await open(data);
    expect(store.getSnapshot()).toMatchObject({ data: null, error: expect.any(String) });
    await store.reply(lastInbound.id);
    expect(http).toHaveBeenCalledTimes(1);
    close();
  });

  it("locks a lost reply until an explicit refresh and never retries after leaving the view", async () => {
    const { store, close } = await open();
    http.mockRejectedValueOnce(new TypeError("Network error"));
    await store.reply(lastInbound.id);
    expect(store.getSnapshot()).toMatchObject({ data: null, error: expect.stringContaining("confirmar el envío") });
    await store.reply(lastInbound.id);
    expect(http).toHaveBeenCalledTimes(2);
    http.mockResolvedValueOnce(response(eligible));
    await store.refresh();
    expect(http.mock.calls[2][1]?.method).toBe("GET");
    http.mockResolvedValueOnce(response({}, 401));
    vi.mocked(businessAccessApi.refresh).mockImplementationOnce(async () => {
      close();
      return {
        accessToken: "renewed", expiresInSeconds: 300, admin: { email: "admin@example.test", remember: true },
        accesses: [], businesses: [],
      };
    });
    await store.reply(lastInbound.id);
    expect(http).toHaveBeenCalledTimes(4);
    expect(store.getSnapshot().data).toBeNull();
  });
});
