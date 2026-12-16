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
  beforeEach(() => {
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
    });
    expect(store.phase).toBe("success");
    expect(store.fields.clientPhone).toBe("");
    await store.load();
    expect(store.receipt).toBeNull();
    expect(store.canSubmit).toBe(false);
  });

  it("refreshes after a conflict without losing customer input", async () => {
    const store = await prepared();
    vi.mocked(publicBookingApi.create).mockRejectedValueOnce(new PublicBookingError(409, "appointment-overlap"));
    vi.mocked(publicBookingApi.slots).mockResolvedValueOnce(["10:00"]);
    await store.submit();
    expect(store.phase).toBe("ready");
    expect(store.error).toContain("ya no está disponible");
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
