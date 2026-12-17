import { describe, expect, it } from "vitest";
import { appointmentCount, emptyFilters, pipelineFilter, pipelineMetrics } from "./pipeline";
import type { Opportunity } from "./opportunityTypes";

const now = Date.parse("2026-12-18T04:00:00Z");
const sale = (id: string, patch: Partial<Opportunity> = {}): Opportunity => ({
  id, stage: "closing", manual: false, owner: null, nextAction: null, outcome: "open",
  createdAt: new Date(now).toISOString(), stageChangedAt: new Date(now).toISOString(), history: [], ...patch,
});

describe("pipeline management", () => {
  it("reproduces the guide without double counting or mixing resolved and open sales", () => {
    const rows = [
      { sale: sale("a", { orderId: "order", estimate: 15000 }), order: { id: "order", stage: "new" as const, total: 80000 } },
      { sale: sale("b", { estimate: 100000 }) },
      { sale: sale("c", { estimate: 140000, nextAction: { text: "Call", dueAt: new Date(now - 1).toISOString() } }) },
      { sale: sale("d") },
      ...Array.from({ length: 5 }, (_, i) => ({ sale: sale(String(i), { outcome: i < 3 ? "won" : "lost" }) })),
    ];
    expect(pipelineMetrics([...rows, ...rows], now)).toEqual({
      open: 4, total: 320000, unknown: 1, overdue: 1, won: 3, lost: 2, rate: 60,
    });
    expect(pipelineMetrics(rows.slice(0, 4), now).rate).toBeNull();
  });

  it("distinguishes zero, cancelled orders, missing estimates and duplicate links", () => {
    const order = { id: "p", stage: "new" as const, total: 100 };
    expect(pipelineMetrics([
      { sale: sale("a", { orderId: "p" }), order }, { sale: sale("b", { orderId: "p" }), order },
      { sale: sale("c", { estimate: 0 }) }, { sale: sale("d") },
      { sale: sale("e", { orderId: "x", estimate: 30 }), order: { id: "x", stage: "cancelled", total: 200 } },
    ], now)).toMatchObject({ total: 130, unknown: 1 });
  });

  it("uses local inclusive dates and keeps action filters separate from closure periods", () => {
    const filter = pipelineFilter({ ...emptyFilters, channel: "instagram", stages: ["closing"],
      task: "overdue", owner: "unassigned", from: "2026-12-17", to: "2026-12-17",
    }, "America/Bogota", now);
    const closed = sale("id", { outcome: "lost", resolvedAt: new Date(now).toISOString() });
    expect(filter("instagram", "closing", closed)).toBe(true);
    expect(filter("instagram", "closing", { ...closed, resolvedAt: "2026-12-18T05:00:00Z" })).toBe(false);
    expect(filter("instagram", "closing", { ...closed, outcome: "open" })).toBe(false);
    expect(filter("whatsapp", "closing", closed)).toBe(false);
    expect(filter("instagram", "offer_sent", closed)).toBe(false);
    expect(filter("instagram", "closing", { ...closed, owner: { id: "op", name: "Operator" } })).toBe(false);
  });
});

it("counts distinct linked visits for filtered opportunities and distinguishes missing access from zero", () => {
  const item = { id: "visit", opportunityId: "a", linked: true, withinWeek: true,
    status: "confirmed" as const, professional: "Ana", date: "2026-12-18", time: "10:00" };
  const visible = new Set(["a", "b"]);
  expect(appointmentCount([item, { ...item, opportunityId: "b" }, { ...item, id: "future", withinWeek: false },
    { ...item, id: "other", opportunityId: "hidden" }, { ...item, id: "candidate", linked: false }], visible)).toBe(1);
  expect(appointmentCount([item], new Set())).toBe(0);
  expect(appointmentCount([], visible)).toBe(0);
  expect(appointmentCount(null, visible)).toBeNull();
  expect(appointmentCount(undefined, visible)).toBeUndefined();
});
