import { afterEach, expect, it, vi } from "vitest";
import { readTracking } from "./publicTrackingApi";

const token = "X".repeat(41) + "-_";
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

it.each(["", "P-001", token.slice(1), token + "X", "#" + token, token.slice(1) + "/", token.slice(1) + "?", token.slice(1) + "="])(
  "rejects a malformed tracking key without making a request (%s)", async (value) => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(readTracking(value, signal)).resolves.toBeNull();
    expect(request).not.toHaveBeenCalled();
  },
);

it("discards a private error body for an expired link or a temporary outage", async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json({ token }, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ message: "Failed to load " + token }, { status: 503 }));
  vi.stubGlobal("fetch", request);
  await expect(readTracking(token, signal)).resolves.toBeNull();
  await expect(readTracking(token, signal)).rejects.toThrow(/^Tracking unavailable$/);
});
