import { describe, expect, it, vi } from "vitest";
import { conversationsApi } from "../../api/pedidosOperationApi";
import { localTime, toInstant } from "./opportunity";

describe("business-local follow-up times", () => {
  it("keeps the business day even when UTC falls on the next day", () => {
    const local = "2026-12-17T23:30";
    const iso = toInstant(local, "America/Bogota");
    expect(iso).toBe("2026-12-18T04:30:00.000Z");
    expect(localTime(iso!, "America/Bogota")).toBe(local);
  });

  it("rejects impossible wall times instead of silently rescheduling", () => {
    expect(toInstant("2026-03-08T02:30", "America/New_York")).toBeNull();
    expect(toInstant("2026-02-30T09:00", "America/Bogota")).toBeNull();
  });
});

it("scopes opportunity commands to the selected role, business, thread and version", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ id: "thread" }));
  vi.stubGlobal("fetch", fetch);
  try {
    const api = conversationsApi("shop", { role: "operator", withToken: call => call("token") });
    const change = { action: "lost" as const, reason: "Price", opportunityId: "sale", expectedVersion: 4, operationId: "retry" };
    await api.opportunity("thread", change);
    expect(fetch.mock.calls[0][0]).toMatch(/shop\/operation\/operator\/conversations\/thread\/opportunities\/actions$/);
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", body: JSON.stringify(change) });
  } finally {
    vi.unstubAllGlobals();
  }
});
