import { describe, expect, it } from "vitest";
import { carrierLabel, trackingLabel } from "./carrierDirectory";
import type { Order } from "./order";
import { assignedTasks, orderMatcher, orderStage, readListFilters, stageToListGroup } from "./orderNavigation";

const order = {
  code: "P-005", stage: "delivered", customerName: "Nora Pérez", customerPhone: "3105559999",
  trackingNumber: "AB-123", courierName: "Carlos", carrier: "Servientrega",
  items: [{ name: "Taza de cerámica" }],
} as Order;

describe("Order navigation", () => {
  it.each(["nora", " PEREZ ", "P005", "310 555-9999", "ab-123", "carlos", "servi", "ceramica"])(
    "finds a closed order by %s", query => {
      expect(orderMatcher(query)(order)).toBe(true);
    },
  );

  it("does not turn punctuation or a different customer into a match", () => {
    expect(orderMatcher("+")(order)).toBe(false);
    expect(orderMatcher("Lucas")(order)).toBe(false);
  });

  it("keeps closed orders out of the scheduled and active counts", () => {
    const scheduled = { ...order, scheduledFor: "2030-01-01T00:00:00Z" };
    expect(orderStage({ ...scheduled, stage: "new" })).toBe("scheduled");
    expect(stageToListGroup(orderStage(scheduled))).toBe("closed");
    expect(stageToListGroup(orderStage({ ...scheduled, stage: "cancelled" }))).toBe("closed");
  });

  it("restores a group and subfilter without adding a global stage filter", () => {
    expect(readListFilters(new URLSearchParams("grupo=closed&etapa=delivered"))).toEqual({
      group: "closed", subFilter: "delivered", stages: [],
    });
  });

  it("supports legacy links and ignores incompatible subfilters", () => {
    expect(readListFilters(new URLSearchParams("estado=ready&etapa=cancelled"))).toEqual({
      group: "preparing", subFilter: "all", stages: ["ready"],
    });
    expect(readListFilters(new URLSearchParams("grupo=invalid&etapa=invalid")).group).toBe("to_prepare");
  });

  it("offers only the assigned queues on the dashboard", () => {
    expect(assignedTasks(false, ["dispatch"]).map(task => task.stage)).toEqual(["ready", "in_transit"]);
    expect(assignedTasks(false, ["preparation"]).map(task => task.stage)).toEqual(["confirmed", "preparing"]);
    expect(assignedTasks(true, [])).toHaveLength(5);
  });

  it("matches own-courier orders by their readable label and formats placeholder tracking", () => {
    const ownCourierOrder = { ...order, carrier: "own_courier" } as Order;
    expect(orderMatcher("envio propio")(ownCourierOrder)).toBe(true);
    expect(carrierLabel("own_courier")).toBe("Envío propio");
    expect(carrierLabel("Servientrega")).toBe("Servientrega");
    expect(trackingLabel("SIN-GUIA-ORD-001")).toBe("Sin guía");
    expect(trackingLabel("AB-123")).toBe("Guía AB-123");
  });
});
