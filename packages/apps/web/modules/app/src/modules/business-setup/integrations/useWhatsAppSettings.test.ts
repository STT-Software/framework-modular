import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAccessStore, businessAccessApi } from "@/modules/business-access";
import { createWhatsAppSettingsStore } from "./useWhatsAppSettings";
import { validateTemplateText, type WhatsAppSettings } from "./whatsapp";

const grant = {
  accessToken: "admin-token",
  expiresInSeconds: 300,
  admin: { email: "admin@example.test", remember: true },
  accesses: [],
  businesses: [],
};

const original: WhatsAppSettings = {
  businessId: "café/uno",
  businessName: "Café Uno",
  mode: "demo",
  demoAvailable: true,
  version: 0,
  status: "disconnected",
  line: null,
  lastCheckedAt: null,
  events: [{ id: "turn-created", enabled: false, templateName: "turno_creado", text: "Tu turno {{codigo}}" }],
  history: [],
};

const at = "2026-06-10T12:30:00Z";
const connected: WhatsAppSettings = {
  ...original,
  version: 1,
  status: "demo-connected",
  line: { displayName: original.businessName, phone: "+1 202 555 0147" },
  lastCheckedAt: at,
  history: [{ action: "connect", at }],
};

const http = vi.fn<typeof fetch>();
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const ready = (store: ReturnType<typeof createWhatsAppSettingsStore>) =>
  vi.waitFor(() => expect(store.getSnapshot().loading).toBe(false), { interval: 1 });

async function open(data: unknown = original) {
  const store = createWhatsAppSettingsStore(original.businessId);
  http.mockResolvedValueOnce(response(data));
  const close = store.subscribe(() => {});
  await ready(store);
  return { store, close };
}

describe("WhatsApp settings", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", http.mockReset());
    const refresh = vi.spyOn(businessAccessApi, "refresh").mockResolvedValue(grant);
    await adminAccessStore.continueWithSession();
    refresh.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("loads the requested business and applies only the returned, versioned snapshots", async () => {
    const { store } = await open();
    const endpoint = expect.stringMatching(/\/business-setup\/businesses\/caf%C3%A9%2Funo\/integrations\/whatsapp$/);
    expect(http).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "GET", credentials: "include", headers: { Authorization: "Bearer admin-token" },
    }));
    http.mockResolvedValueOnce(response(connected));
    const connecting = store.execute({ action: "connect" });
    expect(store.getSnapshot()).toMatchObject({ settings: original, saving: true });
    store.reload();
    expect(await store.execute({ action: "connect" })).toBe(false);
    expect(await connecting).toBe(true);
    expect(http).toHaveBeenCalledTimes(2);
    expect(http).toHaveBeenLastCalledWith(endpoint, expect.objectContaining({
      method: "POST", headers: { Authorization: "Bearer admin-token", "Content-Type": "application/json" },
    }));
    expect(JSON.parse(String(http.mock.calls[1][1]?.body))).toEqual({ action: "connect", version: 0 });
    expect(store.getSnapshot()).toMatchObject({ settings: connected, saving: false });
    http.mockResolvedValueOnce(response({ ...connected, version: 2 }));
    expect(await store.execute({ action: "test", eventId: "turn-created" })).toBe(true);
    expect(JSON.parse(String(http.mock.calls[2][1]?.body))).toEqual({ action: "test", eventId: "turn-created", version: 1 });
  });

  it("validates and trims templates before saving an event while disconnected", async () => {
    const { store } = await open();
    const action = { action: "save-event", eventId: "turn-created", enabled: true } as const;
    expect(await store.execute({ ...action, text: "{{telefono}}" })).toBe(false);
    expect(store.getSnapshot().error).toContain("{{codigo}}");
    expect(http).toHaveBeenCalledTimes(1);
    http.mockResolvedValueOnce(response({ ...original, version: 1 }));
    expect(await store.execute({ ...action, text: "  Turno {{codigo}}  " })).toBe(true);
    expect(JSON.parse(String(http.mock.calls[1][1]?.body))).toEqual({ ...action, text: "Turno {{codigo}}", version: 0 });
    expect(store.getSnapshot().error).toBeNull();
  });

  it("does not allow writes when the demo is unavailable", async () => {
    const { store } = await open({ ...original, demoAvailable: false });
    expect(await store.execute({ action: "connect" })).toBe(false);
    expect(http).toHaveBeenCalledTimes(1);
  });

  it("recovers from an offline initial load only when the user retries", async () => {
    const store = createWhatsAppSettingsStore(original.businessId);
    http.mockRejectedValueOnce(new TypeError("Offline"));
    store.subscribe(() => {});
    await ready(store);
    expect(store.getSnapshot()).toMatchObject({ settings: null, error: expect.stringContaining("conexión") });
    expect(http).toHaveBeenCalledTimes(1);
    http.mockResolvedValueOnce(response(original));
    store.reload();
    await ready(store);
    expect(store.getSnapshot()).toMatchObject({ settings: original, error: null });
  });

  it("renews an expired token once without changing the command or its version", async () => {
    const { store } = await open();
    vi.mocked(businessAccessApi.refresh).mockResolvedValueOnce({ ...grant, accessToken: "next-token" });
    http.mockResolvedValueOnce(response({}, 401)).mockResolvedValueOnce(response(connected));
    expect(await store.execute({ action: "connect" })).toBe(true);
    expect(businessAccessApi.refresh).toHaveBeenCalledTimes(1);
    expect(http.mock.calls[2][1]?.headers).toMatchObject({ Authorization: "Bearer next-token" });
    expect(http.mock.calls[2][1]?.body).toBe(http.mock.calls[1][1]?.body);
  });

  it.each([400, 429])("keeps the current settings after a rejected change (%i)", async (status) => {
    const { store } = await open();
    http.mockResolvedValueOnce(response({}, status));
    expect(await store.execute({ action: "connect" })).toBe(false);
    expect(store.getSnapshot()).toMatchObject({ settings: original, saving: false, error: expect.any(String) });
  });

  it.each([401, 403, 404])("clears business data if access is lost (%i)", async (status) => {
    const { store } = await open(connected);
    http.mockImplementation(async () => response({}, status));
    expect(await store.execute({ action: "check" })).toBe(false);
    expect(store.getSnapshot()).toMatchObject({ settings: null, saving: false, error: expect.any(String) });
    expect(businessAccessApi.refresh).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
    expect(http).toHaveBeenCalledTimes(status === 401 ? 3 : 2);
  });

  it.each([409, 500, "network", "stale"])("requires a manual read after a conflict or uncertain outcome (%s)", async (failure) => {
    const { store } = await open();
    if (failure === "network") http.mockRejectedValueOnce(new TypeError("Offline"));
    else if (failure === "stale") http.mockResolvedValueOnce(response(original));
    else http.mockResolvedValueOnce(response({}, Number(failure)));
    expect(await store.execute({ action: "connect" })).toBe(false);
    expect(store.getSnapshot()).toMatchObject({ settings: null, error: expect.stringContaining("Vuelve a cargar") });
    expect(await store.execute({ action: "connect" })).toBe(false);
    expect(http).toHaveBeenCalledTimes(2);
    http.mockResolvedValueOnce(response(connected));
    store.reload();
    await ready(store);
    expect(http.mock.calls[2][1]?.method).toBe("GET");
    expect(store.getSnapshot()).toMatchObject({ settings: connected, error: null });
  });

  it("ignores late writes after closing the view, even if the same store is reopened", async () => {
    const { store, close } = await open();
    let resolve!: (value: Response) => void;
    http.mockReturnValueOnce(new Promise<Response>((done) => { resolve = done; }));
    const pending = store.execute({ action: "connect" });
    close();
    expect(store.getSnapshot().settings).toBeNull();
    expect(await store.execute({ action: "connect" })).toBe(false);
    http.mockResolvedValueOnce(response({ ...original, version: 2 }));
    store.subscribe(() => {});
    await ready(store);
    resolve(response(connected));
    expect(await pending).toBe(false);
    expect(store.getSnapshot().settings?.version).toBe(2);
  });

  it("does not retry a write if the page closed during session renewal", async () => {
    const { store, close } = await open();
    http.mockResolvedValueOnce(response({}, 401));
    vi.mocked(businessAccessApi.refresh).mockImplementationOnce(async () => {
      close();
      return grant;
    });
    expect(await store.execute({ action: "connect" })).toBe(false);
    expect(http).toHaveBeenCalledTimes(2);
  });

  it.each([{ businessId: "other" }, { mode: "live" }, { line: null }, { events: [null] }, { history: [{ at: "invalid" }] }])(
    "rejects snapshots from another business, another mode or with malformed data (%j)",
    async (overrides) => {
      const { store } = await open({ ...connected, ...overrides });
      expect(store.getSnapshot()).toMatchObject({ settings: null, error: expect.any(String) });
    },
  );
});

describe("WhatsApp template text", () => {
  it.each(["", "   ", "a".repeat(501), "{codigo}", "{{negocio}}}", "{{tel}}", "{{ código }}"])("rejects invalid text", (text) => {
    expect(validateTemplateText(text)).toBeTruthy();
  });

  it.each(["a", "a".repeat(500), "  {{negocio}}\n{{codigo}} {{codigo}}  "])("allows supported text", (text) => {
    expect(validateTemplateText(text)).toBeNull();
  });
});
