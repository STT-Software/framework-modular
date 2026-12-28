import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAccessStore, businessAccessApi } from "@/modules/business-access";
import { createPendingRepliesStore } from "./usePendingReplies";

const grant = {
  accessToken: "admin-token", expiresInSeconds: 300, admin: { email: "admin@example.test", remember: true },
  accesses: [], businesses: [],
};
const entry = { id: "text/1", senderLabel: "••• 123", at: "2026-12-28T12:12:00Z", text: "Hello", quoted: false };
const empty = { connected: true, modules: ["turnos", "pedidos"], total: 0, items: [] };
const pending = { ...empty, total: 1, items: [entry] };
const http = vi.fn<typeof fetch>();
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const ready = (store: ReturnType<typeof createPendingRepliesStore>) =>
  vi.waitFor(() => expect(store.getSnapshot().busy).toBeNull(), { interval: 1 });

async function open(data: unknown = pending) {
  const store = createPendingRepliesStore("café/uno");
  http.mockResolvedValueOnce(response(data));
  const close = store.subscribe(() => {});
  await ready(store);
  return { store, close };
}

describe("WhatsApp replies awaiting assignment", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", http.mockReset());
    vi.spyOn(businessAccessApi, "refresh").mockResolvedValue(grant);
    await adminAccessStore.continueWithSession();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("submits only the chosen module once, then refreshes the twenty visible messages", async () => {
    const items = Array.from({ length: 21 }, (_, index) => ({ ...entry, id: `text/${index + 1}` }));
    const { store, close } = await open({ ...pending, total: 21, items });
    expect(store.getSnapshot().data?.items).toEqual(items.slice(0, 20));
    const endpoint = "/business-setup/businesses/caf%C3%A9%2Funo/integrations/whatsapp/pending";
    expect(http).toHaveBeenCalledWith(expect.stringContaining(endpoint), expect.objectContaining({
      method: "GET", credentials: "include", headers: { Authorization: "Bearer admin-token" },
    }));
    await store.assign("text/21", "turnos");
    expect(http).toHaveBeenCalledTimes(1);
    http.mockResolvedValueOnce(response({ assigned: true }))
      .mockResolvedValueOnce(response({ ...pending, total: 20, items: items.slice(1) }));
    const assignment = store.assign(entry.id, "pedidos");
    expect(store.getSnapshot().busy).toBe("assign");
    await Promise.all([assignment, store.refresh(), store.assign(entry.id, "turnos")]);
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "POST", "GET"]);
    expect(http).toHaveBeenNthCalledWith(2, expect.stringContaining(endpoint + "/text%2F1/assign"), expect.objectContaining({
      credentials: "include", body: JSON.stringify({ module: "pedidos" }),
      headers: { Authorization: "Bearer admin-token", "Content-Type": "application/json" },
    }));
    expect(store.getSnapshot()).toMatchObject({
      data: { total: 20, items: items.slice(1) }, notice: "Respuesta asignada a Pedidos.", error: null,
    });
    await store.assign(entry.id, "pedidos");
    expect(http).toHaveBeenCalledTimes(3);
    close();
    expect(store.getSnapshot().data).toBeNull();
  });

  it("refreshes after a conflict without repeating a command or claiming success", async () => {
    const { store, close } = await open();
    http.mockResolvedValueOnce(response({}, 409)).mockResolvedValueOnce(response(empty));
    await store.assign(entry.id, "turnos");
    expect(store.getSnapshot()).toMatchObject({ data: empty, notice: null, error: expect.stringContaining("ya se asignó") });
    await store.assign(entry.id, "turnos");
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "POST", "GET"]);
    close();
  });

  it("closes only advisor conversations, once, with an empty body and a fresh read", async () => {
    const ordinary = await open();
    await ordinary.store.closeConversation(entry.id);
    expect(http).toHaveBeenCalledTimes(1);
    ordinary.close();
    const { store, close } = await open({ ...pending, modules: [], items: [{ ...entry, advisor: true, messageCount: 3 }] });
    http.mockResolvedValueOnce(response({ closed: true })).mockResolvedValueOnce(response(empty));
    await Promise.all([store.closeConversation(entry.id), store.closeConversation(entry.id)]);
    expect(http).toHaveBeenNthCalledWith(3, expect.stringMatching(/\/pending\/text%2F1\/close$/), expect.objectContaining({
      credentials: "include", body: "{}", method: "POST",
    }));
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET", "POST", "GET"]);
    expect(store.getSnapshot()).toMatchObject({ data: empty, notice: "Conversación cerrada.", error: null });
    close();
  });

  it("reloads a conversation claimed elsewhere without retrying its closure", async () => {
    const { store, close } = await open({ ...pending, items: [{ ...entry, advisor: true }] });
    http.mockResolvedValueOnce(response({}, 409)).mockResolvedValueOnce(response(empty));
    await store.closeConversation(entry.id);
    expect(store.getSnapshot()).toMatchObject({ data: empty, notice: null, error: expect.stringContaining("cambió") });
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "POST", "GET"]);
    close();
  });

  it("preserves confirmed success if the next read fails and only retries the read", async () => {
    const { store, close } = await open();
    http.mockResolvedValueOnce(response({ assigned: true })).mockRejectedValueOnce(new TypeError("Offline"));
    await store.assign(entry.id, "turnos");
    expect(store.getSnapshot()).toMatchObject({ data: null, notice: "Respuesta asignada a Turnos.", error: expect.any(String) });
    await store.assign(entry.id, "turnos");
    http.mockResolvedValueOnce(response(empty));
    await store.refresh();
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "POST", "GET", "GET"]);
    expect(store.getSnapshot().data).toEqual(empty);
    close();
  });

  it.each([403, 500, "network", "malformed"])("blocks a second write after an error (%s)", async (failure) => {
    const { store, close } = await open();
    if (failure === "network") http.mockRejectedValueOnce(new TypeError("Offline"));
    else if (failure === "malformed") http.mockResolvedValueOnce(response({ assigned: false }));
    else http.mockResolvedValueOnce(response({}, Number(failure)));
    await store.assign(entry.id, "turnos");
    expect(store.getSnapshot()).toMatchObject({ data: null, notice: null, error: expect.any(String) });
    await store.assign(entry.id, "turnos");
    expect(http).toHaveBeenCalledTimes(2);
    close();
  });

  it.each([
    { connected: false }, { modules: [] }, { modules: ["turnos"] }, { items: [] },
  ])("rejects unavailable destinations and messages (%j)", async (overrides) => {
    const { store, close } = await open({ ...pending, ...overrides });
    await store.assign(entry.id, "pedidos");
    expect(http).toHaveBeenCalledTimes(1);
    close();
  });

  it.each([
    { modules: ["unknown"] }, { total: -1 }, { items: [null] }, { items: [{ ...entry, at: "invalid" }] },
    { total: 2, items: [entry, entry] }, { items: [{ ...entry, senderLabel: null }] },
    { items: [{ ...entry, advisor: "true" }] }, { items: [{ ...entry, messageCount: -1 }] },
  ])("does not expose malformed snapshots (%j)", async (overrides) => {
    const { store, close } = await open({ ...pending, ...overrides });
    expect(store.getSnapshot()).toMatchObject({ error: expect.any(String), data: null });
    close();
  });

  it("discards stale reads even when the same view is reopened", async () => {
    const { store, close } = await open();
    let resolve!: (value: Response) => void;
    http.mockReturnValueOnce(new Promise<Response>((done) => { resolve = done; }));
    const stale = store.refresh();
    close();
    http.mockResolvedValueOnce(response(empty));
    const unsubscribe = store.subscribe(() => {});
    await ready(store);
    resolve(response(pending));
    await stale;
    expect(store.getSnapshot().data).toEqual(empty);
    unsubscribe();
  });

  it("does not replay an assignment after leaving during a session refresh", async () => {
    const { store, close } = await open();
    http.mockResolvedValueOnce(response({}, 401));
    vi.mocked(businessAccessApi.refresh).mockImplementationOnce(async () => {
      close();
      return grant;
    });
    await store.assign(entry.id, "pedidos");
    expect(http).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().data).toBeNull();
  });
});
