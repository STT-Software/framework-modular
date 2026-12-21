import { afterEach, describe, expect, it, vi } from "vitest";
import { publicBookingApi } from "./publicBookingApi";

const booking = {
  professionalId: "person", date: "2026-12-22", time: "09:00", modality: "virtual",
  clientName: "Ana", clientPhone: "3001234567", service: "Consulta",
} as const;

describe("publicBookingApi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the public routes without a session and posts only customer inputs", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ businessName: "Estudio" }))
      .mockResolvedValueOnce(Response.json(["09:00"]))
      .mockResolvedValueOnce(Response.json({ status: "pending" }, { status: 201 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(publicBookingApi.open("a/b")).resolves.toEqual({ businessName: "Estudio" });
    await expect(publicBookingApi.slots("a/b", "person", booking.date)).resolves.toEqual(["09:00"]);
    await expect(publicBookingApi.create("a/b", booking)).resolves.toEqual({ status: "pending" });
    const root = (import.meta.env.VITE_AGENDAMIENTO_API_URL?.replace(/\/$/, "") ?? "/api/agendamiento") + "/agendamiento/public/a%2Fb";
    const options = { credentials: "omit", cache: "no-store" };
    expect(fetcher).toHaveBeenNthCalledWith(1, root, expect.objectContaining({ ...options, headers: undefined }));
    expect(fetcher).toHaveBeenNthCalledWith(2, root + "/slots?professionalId=person&date=2026-12-22",
      expect.objectContaining({ ...options, method: "GET", headers: undefined }));
    expect(fetcher).toHaveBeenNthCalledWith(3, root + "/appointments", expect.objectContaining({
      ...options, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(booking),
    }));
  });

  it("sends the idempotency key as a header without adding it to the public payload", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: "pending" }, { status: 201 }));
    vi.stubGlobal("fetch", fetcher);
    await publicBookingApi.create("business", booking, "request-123");
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      method: "POST", credentials: "omit", headers: { "Idempotency-Key": "request-123" }, body: JSON.stringify(booking),
    });
  });

  it.each([[404, "booking-unavailable"], [409, "appointment-overlap"], [409, "idempotency-key-mismatch"], [400, "agenda-invalid-slot"]] as const)(
    "retains HTTP %s and the domain code", async (status, code) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code }, { status })));
      await expect(publicBookingApi.create("business", booking)).rejects.toMatchObject({ status, code });
    },
  );
});
