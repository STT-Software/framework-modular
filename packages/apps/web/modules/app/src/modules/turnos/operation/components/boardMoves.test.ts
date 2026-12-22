import { describe, expect, it } from "vitest";
import type { Ticket } from "../types";
import { boardAction, previewChange, waitingSlot } from "./boardMoves";

const order = ["a", "b", "c"];
const waiting = { id: "b", status: "waiting" } as const;
const attending = { id: "b", status: "attending" } as const;

describe("pending board transitions", () => {
  const waiting = order.map(id => ({ id, status: "waiting" } as Ticket));
  const board = { waiting, attending: [], completed: [] };
  it("moves a card immediately without changing the last confirmed order", () => {
    const move = (beforeTicketId: string | null) => previewChange(board, { type: "move", id: "b", beforeTicketId });
    expect(move("a").waiting.map(t => t.id)).toEqual(["b", "a", "c"]);
    expect(move(null).waiting.map(t => t.id)).toEqual(["a", "c", "b"]);
    expect(move("expired")).toBe(board);
    expect(board.waiting.map(t => t.id)).toEqual(order);
  });
  it("preserves ticket identity and does not replay an already confirmed change", () => {
    const called = previewChange(board, { type: "call", id: "b" });
    expect(called.waiting.map(t => t.id)).toEqual(["a", "c"]);
    expect(called.attending).toEqual([attending]);
    expect(previewChange(called, { type: "call", id: "b" })).toBe(called);
    const done = previewChange(called, { type: "complete", id: "b" });
    expect(done.attending).toEqual([]);
    expect(done.completed).toEqual([{ id: "b", status: "completed" }]);
    expect(board.waiting[1].status).toBe("waiting");
  });
  it("lands an older ticket below newer completions in one step", () => {
    const older = { ...waiting[0], status: "attending" as const, createdAt: "2026-12-21T12:00:00Z" };
    const newer = { ...waiting[1], status: "completed" as const, createdAt: "2026-12-21T12:01:00Z" };
    const cards = { waiting: [], attending: [older], completed: [newer] };
    const done = previewChange(cards, { type: "complete", id: older.id });
    expect(done.completed.map(t => t.id)).toEqual([newer.id, older.id]);
  });
});

describe("manual board moves", () => {
  it("can reprioritize while busy with a customer, without calling another one", () => {
    expect(boardAction(waiting, "a", order, "other", true)).toEqual({ type: "move", beforeTicketId: "a" });
    expect(boardAction(waiting, "waiting", order, "other", true)).toEqual({ type: "move", beforeTicketId: null });
    expect(boardAction(waiting, "attending", order, "other", true)).toBeNull();
  });

  it("only allows calling a waiting ticket and completing your own current one", () => {
    expect(boardAction(waiting, "attending", order, null, false)).toEqual({ type: "call" });
    expect(boardAction(waiting, "completed", order, null, true)).toBeNull();
    expect(boardAction(attending, "completed", [], "b", true)).toEqual({ type: "complete" });
    expect(boardAction(attending, "completed", [], "other", true)).toBeNull();
    expect(boardAction(attending, "waiting", order, "b", true)).toBeNull();
    expect(boardAction({ id: "b", status: "completed" }, "attending", order, null, true)).toBeNull();
  });

  it("ignores unchanged positions, filtered reorders and stale or missing targets", () => {
    for (const target of [null, "b", "c", "removed"]) {
      expect(boardAction(waiting, target, order, null, true)).toBeNull();
    }
    expect(boardAction(waiting, "a", order, null, false)).toBeNull();
    expect(boardAction(waiting, "attending", ["a", "c"], null, true)).toBeNull();
    expect(boardAction({ ...waiting, id: "c" }, "waiting", order, null, true)).toBeNull();
  });
});

describe("manual board insertion marker", () => {
  const rect = (id: string) => {
    const top = order.indexOf(id) * 120;
    return { top, bottom: top + 100, left: 10, right: 110 };
  };
  it("distinguishes the two halves of the card, gaps and the end of the column", () => {
    const slot = (y: number) => waitingSlot({ x: 40, y }, order, "b", rect);
    expect(slot(-10)).toBe("a");
    expect(slot(20)).toBe("a");
    expect(slot(50)).toBe("a");
    expect(slot(85)).toBe("b");
    expect(slot(110)).toBe("b");
    expect(slot(200)).toBe("b");
    expect(slot(231)).toBe("c");
    expect(slot(285)).toBe("c");
    expect(slot(290)).toBe("waiting");
    expect(slot(405)).toBe("waiting");
  });
  it("can target the second card of a tablet row", () => {
    const row = (id: string) => id === "b" ? { top: 0, bottom: 100, left: 125, right: 225 } : rect(id);
    expect(waitingSlot({ x: 170, y: 10 }, order, "c", row)).toBe("b");
    expect(waitingSlot({ x: 170, y: 90 }, order, "c", row)).toBe("c");
  });
});
