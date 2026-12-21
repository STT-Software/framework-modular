import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WEEK } from "./configuration";
import { PublicBookingStore } from "./publicBooking.store";
import { publicBookingApi, PublicBookingError, type PublicCalendar } from "./publicBookingApi";

const calendar: PublicCalendar = {
  businessName: "Estudio", timezone: "America/Bogota", rules: { durationMinutes: 60, modality: "both" },
  professionals: ["a", "b"].map(id => ({ id, name: id, specialty: "Diseño", days: WEEK, slotMinutes: 30 })),
};

async function prepared() {
  const store = new PublicBookingStore("business");
  await store.load();
  store.selectTime("09:00");
  store.selectModality("virtual");
  store.update("clientName", "Ana");
  store.update("clientPhone", "+57 300 123 4567");
  store.update("service", "Consulta");
  store.update("notes", "Texto");
  return store;
}

describe("public appointment booking", () => {
  const saved = new Map<string, string>();
  const calls = () => vi.mocked(publicBookingApi.create).mock.calls;
  const disconnect = () => vi.mocked(publicBookingApi.create).mockRejectedValueOnce(new TypeError("offline"));

  beforeEach(() => {
    saved.clear();
    vi.stubGlobal("sessionStorage", {
      getItem: (name: string) => saved.get(name) ?? null,
      setItem: (name: string, value: string) => saved.set(name, value),
      removeItem: (name: string) => saved.delete(name),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T02:00:00Z"));
    vi.spyOn(publicBookingApi, "open").mockResolvedValue(calendar);
    vi.spyOn(publicBookingApi, "slots").mockResolvedValue(["09:00", "10:00"]);
    vi.spyOn(publicBookingApi, "create").mockResolvedValue({
      id: "id", status: "pending", date: "2026-12-15", time: "09:00", modality: "virtual",
      durationMinutes: 60, timezone: calendar.timezone, professionalName: "a", service: "Consulta",
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("uses the business date and ignores late responses from an earlier selection", async () => {
    const store = new PublicBookingStore("business");
    const load = store.load();
    expect(store.phase).toBe("loading");
    await load;
    expect(store.date).toBe("2026-12-15");
    expect(publicBookingApi.slots).toHaveBeenCalledWith("business", "a", "2026-12-15");
    store.selectTime("09:00");
    let finish!: (times: string[]) => void;
    vi.mocked(publicBookingApi.slots).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const slow = store.choose("b", "2026-12-16");
    expect(store.time).toBe("");
    expect(store.loadingSlots).toBe(true);
    await store.choose("a", "2026-12-17");
    finish(["13:00"]);
    await slow;
    expect(store.times).toEqual(["09:00", "10:00"]);
    await store.choose("b", "2026-12-14");
    expect(store.times).toEqual([]);
    expect(store.canSubmit).toBe(false);
  });

  it("locks single modality and prevents duplicate submissions", async () => {
    vi.mocked(publicBookingApi.open).mockResolvedValueOnce({ ...calendar, rules: { durationMinutes: 60, modality: "in_person" } });
    const store = await prepared();
    expect(store.modality).toBe("in_person");
    const sending = store.submit();
    expect(store.sending).toBe(true);
    await Promise.all([sending, store.submit()]);
    expect(publicBookingApi.create).toHaveBeenCalledTimes(1);
    expect(publicBookingApi.create).toHaveBeenCalledWith("business", {
      professionalId: "a", date: store.date, time: "09:00", modality: "in_person",
      clientName: "Ana", clientPhone: "+573001234567", service: "Consulta", notes: "Texto",
    }, expect.any(String));
    expect(store.phase).toBe("success");
    expect(store.fields.clientPhone).toBe("");
    await store.load();
    expect(store.receipt).toBeNull();
    expect(store.canSubmit).toBe(false);
  });

  it("keeps the same request after losing the response and clears it after success", async () => {
    const store = await prepared();
    disconnect();
    await store.submit();
    const key = calls()[0][2];
    expect(key).toBeTruthy();
    expect(store.time).toBe("09:00");
    expect(store.error).toContain("sin duplicar");
    expect(store.canSubmit).toBe(true);
    expect(saved.size).toBe(1);
    const raw = [...saved.values()][0];
    expect(raw).toContain(key);
    expect(raw).not.toMatch(/Ana|3001234567|Consulta|Texto/);
    await store.submit();
    expect(calls()[1]).toEqual(calls()[0]);
    expect(store.receipt?.id).toBe("id");
    expect(saved.size).toBe(0);
    await store.load();
    store.selectTime("09:00");
    store.selectModality("virtual");
    store.update("clientName", "Ana");
    store.update("clientPhone", "+573001234567");
    store.update("service", "Consulta");
    store.update("notes", "Texto");
    await store.submit();
    expect(calls()[2][2]).not.toBe(key);
  });

  it("recovers in the same tab even when the original time is no longer listed", async () => {
    const original = await prepared();
    await original.choose("b", "2026-12-16");
    original.selectTime("09:00");
    disconnect();
    await original.submit();
    const other = new PublicBookingStore("another");
    await other.load();
    expect(other.time).toBe("");
    vi.mocked(publicBookingApi.slots).mockResolvedValueOnce(["10:00"]);
    const restored = new PublicBookingStore("business");
    await restored.load();
    expect(restored.restoring).toBe(true);
    expect(restored.time).toBe("09:00");
    expect(restored.times).toEqual(["10:00"]);
    expect(restored.fields.clientPhone).toBe("");
    for (const field of ["clientName", "clientPhone", "service", "notes"] as const) {
      restored.update(field, original.fields[field]);
    }
    await restored.submit();
    expect(calls()[1]).toEqual(calls()[0]);
    expect(restored.phase).toBe("success");
    expect(saved.size).toBe(0);
  });

  it.each(["time", "modality", "clientName", "clientPhone", "notes", "service", "professional", "date"] as const)(
    "discards the key after changing %s", async field => {
      const store = await prepared();
      disconnect();
      await store.submit();
      if (field === "time") store.selectTime("10:00");
      else if (field === "modality") store.selectModality("in_person");
      else if (field === "professional" || field === "date") {
        await store.choose(field === "professional" ? "b" : "a", field === "date" ? "2026-12-16" : store.date);
        store.selectTime("09:00");
      } else store.update(field, store.fields[field] + "1");
      expect(saved.size).toBe(0);
      await store.submit();
      expect(calls()[1][2]).not.toBe(calls()[0][2]);
    },
  );

  it("does not interpret an idempotency mismatch as a slot overlap", async () => {
    const store = await prepared();
    vi.mocked(publicBookingApi.create).mockRejectedValueOnce(new PublicBookingError(409, "idempotency-key-mismatch"));
    await store.submit();
    expect(store.error).toContain("no coinciden");
    expect(store.time).toBe("09:00");
    expect(publicBookingApi.slots).toHaveBeenCalledTimes(1);
  });

  it("refreshes after a conflict without losing customer input", async () => {
    const store = await prepared();
    vi.mocked(publicBookingApi.create).mockRejectedValueOnce(new PublicBookingError(409, "appointment-overlap"));
    vi.mocked(publicBookingApi.slots).mockResolvedValueOnce(["10:00"]);
    await store.submit();
    expect(store.phase).toBe("ready");
    expect(store.error).toContain("ya no está disponible");
    expect(saved.size).toBe(0);
    expect(store.fields).toEqual({ clientName: "Ana", clientPhone: "+57 300 123 4567", service: "Consulta", notes: "Texto" });
    expect(store.modality).toBe("virtual");
    expect(store.times).toEqual(["10:00"]);
    expect(store.time).toBe("");
    expect(store.canSubmit).toBe(false);
    store.selectTime("10:00");
    expect(store.canSubmit).toBe(true);
  });

  it("handles unavailable businesses on opening and after a change of date", async () => {
    const unavailable = new PublicBookingError(404, "booking-unavailable");
    const store = new PublicBookingStore("business");
    vi.mocked(publicBookingApi.open).mockRejectedValueOnce(unavailable);
    await store.load();
    expect(store.phase).toBe("unavailable");
    expect(publicBookingApi.slots).not.toHaveBeenCalled();
    await store.load();
    vi.mocked(publicBookingApi.slots).mockRejectedValueOnce(unavailable);
    await store.choose("a", "2026-12-17");
    expect(store.phase).toBe("unavailable");
  });
});
