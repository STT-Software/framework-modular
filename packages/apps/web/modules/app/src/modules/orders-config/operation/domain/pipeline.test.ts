import { formatCOP } from "./order";
import { assistanceMetrics, currentSuggestion, duplicateCriteria, waitForAnalysis } from "./assistance";
import type { Conversation } from "./conversationsDomain";
import { describe, expect, it } from "vitest";
import { appointmentCount, emptyFilters, pipelineFilter, openValue, pipelineMetrics } from "./pipeline";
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
      open: 4, total: 320000, stageTotals: { closing: 320000 }, unknown: 1, overdue: 1, won: 3, lost: 2, rate: 60,
    });
    expect(pipelineMetrics(rows.slice(0, 4), now).rate).toBeNull();
  });

  it.each([
    [30000.300000000003, "$ 30.000,30", 60000.6, "$ 60.000,60"],
    [30000, "$ 30.000", 60000, "$ 60.000"],
  ] as const)("keeps cards, columns and the summary consistent for %s", (total, card, sum, summary) => {
    const rows = ["first", "second"].map(id => ({
      sale: sale(id, { orderId: id, stage: "initial_contact" }), order: { id, total, stage: "new" as const },
    }));
    for (const row of rows) expect(formatCOP(openValue(row.sale, row.order)!)).toBe(card);
    for (const stage of ["offer_sent", "initial_contact"] as const) {
      rows[1].sale.stage = stage;
      const stats = pipelineMetrics(rows, now);
      expect(stats.total).toBe(sum);
      expect(formatCOP(stats.total)).toBe(summary);
      expect(Object.values(stats.stageTotals).map(formatCOP)).toEqual(stage === "offer_sent" ? [card, card] : [summary]);
    }
  });

  it("distinguishes zero, cancelled orders, missing estimates and duplicate links", () => {
    const order = { id: "p", stage: "new" as const, total: 100 };
    expect(pipelineMetrics([
      { sale: sale("a", { orderId: "p" }), order }, { sale: sale("b", { orderId: "p" }), order },
      { sale: sale("c", { estimate: 0 }) }, { sale: sale("d") },
      { sale: sale("e", { orderId: "x", estimate: 30 }), order: { id: "x", stage: "cancelled", total: 200 } },
    ], now)).toMatchObject({ total: 130, stageTotals: { closing: 130 }, unknown: 1 });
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

describe("pipeline assistance", () => {
  const at = new Date(now).toISOString();
  function fixture() {
    const opportunity = sale("cycle", { messageOffset: 1 });
    const thread: Conversation = {
      id: "chat", businessId: "shop", version: 2, channel: "whatsapp",
      contact: { name: "Ana", phone: "3001234567", avatarColor: "#475569" },
      status: "open", attentionMode: "human", needsAttention: false, aiActive: false, unreadCount: 0, starred: false,
      assignedOperatorId: null, assignedOperatorName: null, lastActivityAt: at, createdAt: at, updatedAt: at,
      messages: Array.from({ length: 7 }, (_, i) => ({ author: "customer", id: String(i), conversationId: "chat",
        createdAt: at, text: "Hola", isInternalNote: i === 1 })),
      events: [], opportunities: [opportunity], pipelineOverride: null, crmStageOverride: null,
    };
    const suggestion = { stage: "closing" as const, ruleVersion: "local-1", settingsVersion: 1, threadVersion: 2,
      incomingCount: 5, confidence: "high" as const, reason: "Purchase intent" };
    const event = { operationId: "a", action: "analyze" as const, actor: { id: "admin", name: "Ana" },
      at, before: null, after: { ...opportunity, history: [] }, suggestion };
    return { opportunity, thread, event };
  }

  it("separates automated moves from proposals and catches duplicate criteria", () => {
    const { thread, opportunity, event } = fixture();
    opportunity.history.push({ ...event, suggestion: { ...event.suggestion, automated: "moved", threshold: "high" } });
    expect(currentSuggestion(thread, opportunity, { enabled: true, version: 1 })).toBeUndefined();
    expect(assistanceMetrics([thread]).stages.get("closing")?.moved).toBe(1);
    expect(duplicateCriteria([{ stage: "closing", phrase: "Ya pagué", threshold: "high" },
      { stage: "offer_sent", phrase: " ya  pague ", threshold: "suggest" }])).toBe(true);
  });

  it("applies the timing limits to customer messages from the current cycle only", () => {
    const { opportunity, thread, event } = fixture();
    expect(waitForAnalysis(thread, opportunity, now + 59_000)).toContain("1 s");
    expect(waitForAnalysis(thread, opportunity, now + 60_000)).toBe("");
    opportunity.history.push(event);
    expect(waitForAnalysis(thread, opportunity, now + 180_000)).toContain("3 mensajes");
    thread.messages.push(...thread.messages.slice(-3));
    expect(waitForAnalysis(thread, opportunity, now + 179_000)).toContain("1 s");
    expect(waitForAnalysis(thread, opportunity, now + 180_000)).toBe("");
  });

  it("hides stale and paused proposals and attributes a correction to the proposed stage", () => {
    const { opportunity, thread, event } = fixture();
    const settings = { enabled: true, version: 1 };
    opportunity.history.push(event);
    expect(currentSuggestion(thread, opportunity, settings)).toEqual(event.suggestion);
    expect(currentSuggestion({ ...thread, version: 3 }, opportunity, settings)).toBeUndefined();
    expect(currentSuggestion(thread, opportunity, { ...settings, version: 2 })).toBeUndefined();
    expect(currentSuggestion(thread, { ...opportunity, assistancePaused: true }, settings)).toBeUndefined();
    expect(assistanceMetrics([thread]).averageSeconds).toBeNull();
    opportunity.history.push({ ...event, suggestion: undefined, reviewedId: "a", operationId: "b",
      action: "correctSuggestion", at: new Date(now + 12_000).toISOString(), after: { ...event.after, stage: "offer_sent" } });
    const result = assistanceMetrics([thread]);
    expect(result.averageSeconds).toBe(12);
    expect(result.stages.get("closing")).toEqual({ moved: 0, generated: 1, corrected: 1, dismissed: 0, accepted: 0 });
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
