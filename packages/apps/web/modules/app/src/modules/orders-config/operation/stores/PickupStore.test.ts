import { describe, expect, it, vi } from "vitest";
import { PedidosOperationApiError, type pickupsApi } from "../../api/pedidosOperationApi";
import { appointmentsCsv } from "../pickupCsv";
import { PICKUP_TRANSITIONS, filterPickups, type PickupStatus, type Pickup, type RecurringPickup } from "../domain/pickupDomain";
import { PickupStore } from "./PickupStore";

const input = {
  kind: "occasional" as const, carrier: "TCC", warehouse: "Norte", dispatcher: "Ana Ruiz",
  date: "2026-12-17", timeSlot: "14:00 - 16:00", packages: 3,
};
const audit = { businessId: "business", createdAt: "2026-12-16T14:00:00Z", updatedAt: "2026-12-16T14:00:00Z" };
const pickup: Pickup = {
  ...input, ...audit, id: "pickup", createdBy: "admin@example.test", code: "REC-001", status: "scheduled",
};
const schedule: RecurringPickup = {
  ...audit, id: "schedule", carrier: "TCC", warehouse: "Norte", address: "Calle 1", days: ["monday", "friday"],
  enabled: true, dispatcherFirstName: "Ana", dispatcherLastName: "Ruiz", packages: 1, notes: "", slot: "morning",
  updatedBy: "operator@example.test",
};

function setup() {
  const api = {
    list: vi.fn<typeof pickupsApi.list>().mockResolvedValue({ pickups: [], schedules: [] }),
    create: vi.fn<typeof pickupsApi.create>().mockResolvedValue(pickup),
    updateStatus: vi.fn<typeof pickupsApi.updateStatus>(),
    saveSchedule: vi.fn<typeof pickupsApi.saveSchedule>().mockResolvedValue(schedule),
    setActive: vi.fn<typeof pickupsApi.setActive>().mockResolvedValue({ ...schedule, enabled: false }),
  };
  const store = new PickupStore("business", { role: "operator", withToken: call => call("token"), api });
  return { store, api };
}

describe("PickupStore", () => {
  it("starts empty, fetches server data and prevents concurrent creates", async () => {
    const { store, api } = setup();
    expect(store.pickups).toEqual([]);
    const loading = store.load();
    expect(store.loading).toBe(true);
    await loading;
    expect(api.list).toHaveBeenCalledWith("token", "business", "operator");
    expect(store.schedules).toEqual([]);
    const creating = store.create(input);
    expect(store.saving).toBe(true);
    expect((await store.create(input)).ok).toBe(false);
    await creating;
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(store.pickups).toEqual([pickup]);
    expect(store.saving).toBe(false);
    api.list.mockResolvedValue({ pickups: [pickup], schedules: [schedule] });
    await store.load();
    expect(store.schedules).toEqual([schedule]);
    expect(store.pickups).toHaveLength(1);
  });

  it("offers only valid destinations and no actions after completion", () => {
    expect(PICKUP_TRANSITIONS).toEqual({
      scheduled: ["assigned", "incident", "completed"],
      assigned: ["incident", "completed"],
      incident: ["assigned", "scheduled", "completed"],
      completed: [],
    });
  });

  it("updates filters and CSV from the saved pickup and blocks concurrent changes", async () => {
    const { store, api } = setup();
    await store.create(input);
    const visible = (status: PickupStatus) =>
      filterPickups(store.pickups, { kind: "occasional", carrier: null, statuses: [status] });
    const assigned = { ...pickup, status: "assigned" as const, updatedBy: "operator@example.test" };
    api.updateStatus.mockResolvedValueOnce(assigned);
    const pending = store.updateStatus(pickup.id, "assigned");
    expect(visible("scheduled")).toEqual([pickup]);
    expect((await store.updateStatus(pickup.id, "completed")).ok).toBe(false);
    await pending;
    expect(api.updateStatus).toHaveBeenCalledTimes(1);
    expect(visible("scheduled")).toEqual([]);
    expect(visible("assigned")).toEqual([assigned]);

    const note = 'Sin vehículo, "ruta 2"';
    api.updateStatus.mockResolvedValueOnce({ ...assigned, status: "incident", statusNote: note });
    await store.updateStatus(pickup.id, "incident", `  ${note}  `);
    expect(api.updateStatus).toHaveBeenLastCalledWith("token", "business", "operator", pickup.id, { status: "incident", note });
    expect(visible("assigned")).toEqual([]);
    const csv = appointmentsCsv(visible("incident"));
    expect(csv).toContain("Nota del estado");
    expect(csv).toContain('Con novedad,3,Ana Ruiz,"Sin vehículo, ""ruta 2"""');

    api.updateStatus.mockResolvedValueOnce({ ...assigned, status: "completed" });
    await store.updateStatus(pickup.id, "completed", "   ");
    expect(api.updateStatus).toHaveBeenLastCalledWith("token", "business", "operator", pickup.id, { status: "completed" });
    expect(visible("incident")).toEqual([]);
    expect(appointmentsCsv(visible("completed"))).toContain("Completada,3,Ana Ruiz,");
    expect(appointmentsCsv(store.pickups)).not.toContain("Sin vehículo");
  });

  it.each([
    ["forbidden", 403, "Despacho"],
    ["not-found", 404, "ya no está disponible"],
    ["validation", 409, "cambio de estado"],
  ] as const)("reports %s without applying a failed status change", async (kind, status, message) => {
    const { store, api } = setup();
    await store.create(input);
    api.updateStatus.mockRejectedValueOnce(new PedidosOperationApiError(kind, status, "Rejected"));
    expect((await store.updateStatus(pickup.id, "assigned")).ok).toBe(false);
    expect(store.error).toContain(message);
    expect(store.pickups).toEqual([pickup]);
    expect(store.saving).toBe(false);
    api.updateStatus.mockResolvedValueOnce({ ...pickup, status: "assigned" });
    expect((await store.updateStatus(pickup.id, "assigned")).ok).toBe(true);
    expect(store.error).toBeNull();
  });

  it("creates, edits and pauses schedules using the server response", async () => {
    const { store, api } = setup();
    const { carrier, warehouse, address, days, dispatcherFirstName, dispatcherLastName, packages, notes, slot } = schedule;
    const data = { carrier, warehouse, address, days, dispatcherFirstName, dispatcherLastName, packages, notes, slot };
    await store.saveSchedule(data);
    expect(store.schedules).toEqual([schedule]);
    api.saveSchedule.mockResolvedValue({ ...schedule, packages: 2 });
    await store.saveSchedule({ ...data, packages: "2" }, schedule.id);
    expect(store.schedules).toHaveLength(1);
    expect(store.schedules[0].packages).toBe(2);
    await store.toggleActive(schedule.id);
    expect(api.setActive).toHaveBeenCalledWith("token", "business", "operator", schedule.id, false);
    expect(store.schedules[0].enabled).toBe(false);
  });

  it("propagates failures without optimistic mutations, reuses the key on retry and hides revoked data", async () => {
    const { store, api } = setup();
    api.create.mockRejectedValueOnce(new Error("Servicio no disponible"));
    expect(await store.create(input)).toEqual({ ok: false, error: "Servicio no disponible" });
    expect(store.pickups).toEqual([]);
    expect(store.error).toBe("Servicio no disponible");
    await store.create(input);
    expect(api.create.mock.calls[0][4]).toEqual(api.create.mock.calls[1][4]);
    expect(store.error).toBeNull();
    api.list.mockRejectedValue(new PedidosOperationApiError("forbidden", 403, "Forbidden"));
    expect(await store.load()).toBe(false);
    expect(store.error).toContain("Despacho");
    expect(store.loading).toBe(false);
    expect(store.pickups).toEqual([]);
  });
});
