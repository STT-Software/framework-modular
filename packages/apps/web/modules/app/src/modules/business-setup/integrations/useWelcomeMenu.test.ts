import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAccessStore, businessAccessApi } from "@/modules/business-access";
import { createWelcomeMenuStore } from "./useWelcomeMenu";

const grant = {
  accessToken: "admin-token", expiresInSeconds: 300, admin: { email: "admin@example.test", remember: true },
  accesses: [], businesses: [],
};
const buttons = [{ id: "turnos", title: "Turnos" }, { id: "advisor", title: "Asesor" }];
const menu = { enabled: false, available: true, greeting: "Welcome!", modules: ["turnos"], buttons };
const greeting = { state: "menu", buttons, reply: menu.greeting };
const routed = { state: "turnos", buttons: [], reply: null };
const http = vi.fn<typeof fetch>();
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const menuPath = "/business-setup/businesses/caf%C3%A9%2Funo/integrations/whatsapp/menu";

async function open(data: unknown = menu) {
  const store = createWelcomeMenuStore("café/uno");
  http.mockResolvedValueOnce(response(data));
  const close = store.subscribe(() => {});
  await vi.waitFor(() => expect(store.getSnapshot().busy).toBeNull(), { interval: 1 });
  return { store, close };
}

describe("WhatsApp welcome menu", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", http.mockReset());
    vi.spyOn(businessAccessApi, "refresh").mockResolvedValue(grant);
    await adminAccessStore.continueWithSession();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reads on open and changes only the enabled flag once per confirmed action", async () => {
    const { store, close } = await open();
    expect(http).toHaveBeenCalledWith(expect.stringContaining(menuPath), expect.objectContaining({
      method: "GET", credentials: "include", headers: { Authorization: "Bearer admin-token" },
    }));
    await store.settings(false);
    expect(http).toHaveBeenCalledTimes(1);
    const enabled = { ...menu, enabled: true };
    http.mockResolvedValueOnce(response(enabled));
    await Promise.all([store.settings(true), store.settings(true)]);
    expect(http).toHaveBeenCalledTimes(2);
    expect(http).toHaveBeenLastCalledWith(expect.stringContaining(menuPath), expect.objectContaining({
      method: "PUT", credentials: "include", body: JSON.stringify({ enabled: true }),
    }));
    expect(store.getSnapshot().menu).toEqual(enabled);
    close();
  });

  it.each([{ available: false }, { modules: [] }])("blocks activation but still permits disabling (%j)", async (limits) => {
    const config = { ...menu, ...limits };
    const disabled = await open(config);
    await disabled.store.settings(true);
    expect(http).toHaveBeenCalledTimes(1);
    disabled.close();
    const { store, close } = await open({ ...config, enabled: true });
    http.mockResolvedValueOnce(response(config));
    await store.settings(false);
    expect(http.mock.calls.at(-1)?.[1]?.body).toBe(JSON.stringify({ enabled: false }));
    expect(store.getSnapshot().menu).toEqual(config);
    close();
  });

  it("requires a fresh GET after an uncertain or inconsistent write", async () => {
    const { store, close } = await open();
    http.mockResolvedValueOnce(response(menu));
    await store.settings(true);
    await store.settings(true);
    expect(store.getSnapshot()).toMatchObject({ menu: null, error: expect.stringContaining("confirmar") });
    http.mockResolvedValueOnce(response(menu));
    await store.settings();
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "PUT", "GET"]);
    close();
  });

  it("previews without a linked line using only text and offered choices, never the real menu endpoint", async () => {
    const { store, close } = await open({ ...menu, available: false });
    expect(await store.tryMessage({ text: "Hi" })).toBe(false);
    store.resetPreview(true);
    for (const input of [{ text: "  " }, { text: "a".repeat(301) }, { choice: "turnos" as const }]) {
      expect(await store.tryMessage(input)).toBe(false);
    }
    http.mockResolvedValueOnce(response(greeting)).mockResolvedValueOnce(response(routed));
    const pending = store.tryMessage({ text: "  Hello! " });
    expect(await store.tryMessage({ text: "Duplicate" })).toBe(false);
    expect(await pending).toBe(true);
    expect(await store.tryMessage({ choice: "pedidos" })).toBe(false);
    expect(await store.tryMessage({ choice: "turnos" })).toBe(true);
    expect(await store.tryMessage({ choice: "advisor" })).toBe(false);
    expect(http).toHaveBeenCalledTimes(3);
    expect(http).toHaveBeenLastCalledWith(expect.stringContaining(menuPath + "/preview"), expect.objectContaining({
      method: "POST", credentials: "include", headers: { Authorization: "Bearer admin-token", "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ text: "Hello!" }, { choice: "turnos" }] }),
    }));
    expect(store.getSnapshot().steps?.at(-1)).toEqual({ message: { choice: "turnos" }, label: "Turnos", result: routed });
    store.resetPreview(false);
    expect(store.getSnapshot().steps).toBeNull();
    close();
  });

  it("bounds the history, discards it on reset and ignores stale responses in a new conversation", async () => {
    const { store, close } = await open();
    store.resetPreview(true);
    http.mockImplementation(async () => response(greeting));
    for (let index = 0; index < 20; index++) expect(await store.tryMessage({ text: "a".repeat(300) })).toBe(true);
    expect(await store.tryMessage({ text: "Extra" })).toBe(false);
    expect(http).toHaveBeenCalledTimes(21);
    store.resetPreview(true);
    let resolve!: (value: Response) => void;
    http.mockReturnValueOnce(new Promise<Response>((done) => { resolve = done; }));
    const stale = store.tryMessage({ text: "Previous" });
    store.resetPreview(true);
    await store.tryMessage({ text: "Next" });
    resolve(response(routed));
    expect(await stale).toBe(false);
    expect(http.mock.calls.at(-1)?.[1]?.body).toBe(JSON.stringify({ messages: [{ text: "Next" }] }));
    expect(store.getSnapshot().steps).toHaveLength(1);
    close();
    expect(store.getSnapshot()).toMatchObject({ menu: null, steps: null });
  });

  it("keeps only successful steps and discards malformed results", async () => {
    const { store, close } = await open();
    store.resetPreview(true);
    http.mockResolvedValueOnce(response(greeting)).mockResolvedValueOnce(response({ ...routed, state: "unknown" }));
    await store.tryMessage({ text: "Hello!" });
    expect(await store.tryMessage({ choice: "turnos" })).toBe(false);
    expect(store.getSnapshot().steps).toHaveLength(1);
    expect(store.getSnapshot().previewError).toBeTruthy();
    close();
  });

  it("does not repeat a settings change after leaving during session renewal", async () => {
    const { store, close } = await open();
    http.mockResolvedValueOnce(response({}, 401));
    vi.mocked(businessAccessApi.refresh).mockImplementationOnce(async () => {
      close();
      return grant;
    });
    await store.settings(true);
    expect(http).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().menu).toBeNull();
  });
});
