import { afterEach, expect, it, vi } from "vitest";
import { readTracking } from "./publicTrackingApi";

const token = "X".repeat(43);
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

it("reads only with the private link and omits credentials, cache and referrer", async () => {
  const view = { businessName: "Demo", snapshot: { status: "waiting", ahead: 2 } };
  const request = vi.fn().mockResolvedValue(Response.json(view));
  vi.stubGlobal("fetch", request);
  await expect(readTracking(token, signal)).resolves.toEqual(view);
  expect(request).toHaveBeenCalledWith(expect.stringContaining("/turnos/tracking/" + token), {
    credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal,
  });
});

it("distinguishes invalid or expired links from temporary outages", async () => {
  const request = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", request);
  await expect(readTracking("P-001", signal)).resolves.toBeNull();
  expect(request).not.toHaveBeenCalled();
  await expect(readTracking(token, signal)).resolves.toBeNull();
  await expect(readTracking(token, signal)).rejects.toThrow();
});
