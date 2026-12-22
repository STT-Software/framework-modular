import { describe, expect, it } from "vitest";
import { roomQuery } from "../api/operationApi";
import type { RoomCall } from "../types";
import { historyPage, shouldAnnounce } from "./room";

function call(second: number): RoomCall {
  return {
    ticketId: String(second),
    code: "A-" + second,
    queueId: "a",
    queueName: "Asesoría",
    customer: null,
    calledAt: new Date(second * 1000).toISOString(),
    recallCount: 0,
    status: "attending",
  };
}

describe("waiting room", () => {
  it("keeps the shared link and scopes a dedicated monitor to its queue", () => {
    expect(roomQuery(undefined)).toBe("");
    expect(roomQuery(undefined, "display")).toBe("?view=display");
    expect(roomQuery(undefined, "preview")).toBe("?view=preview");
    expect(roomQuery("a&b")).toBe("?queueId=a%26b");
    expect(roomQuery("caja", "preview")).toBe("?view=preview&queueId=caja");
    expect(roomQuery("caja", "display")).toBe("?view=display&queueId=caja");
    expect(roomQuery("", "display")).toBe("?view=display&queueId=");
  });

  it("only announces a new call, including the first after an empty wait", () => {
    expect(shouldAnnounce(undefined, call(2))).toBe(false);
    expect(shouldAnnounce("", call(2))).toBe(true);
    expect(shouldAnnounce(call(2).calledAt, call(3))).toBe(true);
    expect(shouldAnnounce(call(2).calledAt, call(2))).toBe(false);
    expect(shouldAnnounce(call(2).calledAt, call(1))).toBe(false);
    expect(shouldAnnounce(call(2).calledAt, null)).toBe(false);
  });

  it("announces a repeat for the same turn once, without replay on refresh or reconnect", () => {
    const first = call(1);
    const repeat = { ...first, calledAt: call(6).calledAt, recallCount: 1 };
    expect(shouldAnnounce(first.calledAt, repeat)).toBe(true);
    expect(shouldAnnounce(repeat.calledAt, repeat)).toBe(false);
    expect(shouldAnnounce(undefined, repeat)).toBe(false);
    expect(shouldAnnounce(repeat.calledAt, first)).toBe(false);
  });

  it("rotates four calls at a time with no duplicates on the last page", () => {
    const calls = Array.from({ length: 10 }, (_, i) => call(10 - i));
    expect(historyPage([], 0)).toEqual([]);
    expect(historyPage(calls, 0)).toEqual(calls.slice(0, 4));
    expect(historyPage(calls, 1)).toEqual(calls.slice(4, 8));
    expect(historyPage(calls, 2)).toEqual(calls.slice(8));
    expect(historyPage(calls, 3)).toEqual(historyPage(calls, 0));
  });
});
