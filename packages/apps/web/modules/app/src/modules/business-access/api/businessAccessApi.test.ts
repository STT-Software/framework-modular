import { afterEach, beforeEach, expect, it, vi } from "vitest";

const now = new Date("2026-12-22T15:00:00Z");
let values: Map<string, string>;
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(now);
  values = new Map();
  vi.stubGlobal("sessionStorage", {
    setItem: (key: string, value: string) => values.set(key, value),
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it.each(["60", "Tue, 22 Dec 2026 15:01:00 GMT"])("honors Retry-After %s across concurrent refreshes and a reload", async header => {
  const request = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": header } }))
    .mockResolvedValueOnce(Response.json({ accessToken: "renewed" }));
  vi.stubGlobal("fetch", request);
  const { businessAccessApi } = await import("./businessAccessApi");
  const original = [businessAccessApi.refresh(), businessAccessApi.refresh()];
  for (const attempt of original) await expect(attempt).rejects.toMatchObject({ kind: "rate-limited", retryAt: +now + 60000 });
  vi.resetModules();
  const { businessAccessApi: restored } = await import("./businessAccessApi");
  vi.setSystemTime(+now + 59999);
  await expect(restored.refresh()).rejects.toMatchObject({ kind: "rate-limited", retryAfterSeconds: 1 });
  expect(request).toHaveBeenCalledTimes(1);
  vi.setSystemTime(+now + 60000);
  await expect(restored.refresh()).resolves.toEqual({ accessToken: "renewed" });
  expect(request).toHaveBeenCalledTimes(2);
  expect(values.size).toBe(0);
});

it.each([null, "invalid", "0"])("keeps a 429 with header %s distinct from a disconnection", async header => {
  const request = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429, headers: header ? { "Retry-After": header } : {} }))
    .mockRejectedValueOnce(new TypeError("Offline"))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", request);
  const { businessAccessApi, SessionRefreshError } = await import("./businessAccessApi");
  await expect(businessAccessApi.refresh()).rejects.toMatchObject({ kind: "rate-limited", retryAt: 0 });
  await expect(businessAccessApi.refresh()).rejects.toMatchObject({ kind: "network", retryAt: 0 });
  await expect(businessAccessApi.refresh()).rejects.not.toBeInstanceOf(SessionRefreshError);
});
