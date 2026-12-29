import { afterEach, expect, it, vi } from "vitest";
import { loadBoardTickets, loadQueueBoard, operationApi } from "./operationApi";

afterEach(() => vi.unstubAllGlobals());

it.each([["admin", "insights"], ["operator", "operation"]] as const)("submits the explicit WhatsApp choice on the %s ticket route", async (role, path) => {
  const request = vi.fn().mockImplementation(async () => Response.json({ created: true }));
  vi.stubGlobal("fetch", request);
  const ticket = { customerName: "Cliente", clientRequestId: "ticket-1", whatsappConsent: false };
  const accepted = { ...ticket, customerPhone: "+573001234567", whatsappConsent: true, clientRequestId: "ticket-2" };
  for (const body of [ticket, accepted]) {
    await operationApi.create("token", role, "shop", "queue", body);
    expect(request).toHaveBeenLastCalledWith(
      expect.stringContaining(`/turnos/businesses/shop/${path}/queues/queue/tickets`),
      expect.objectContaining({ method: "POST", body: JSON.stringify(body) }),
    );
  }
});

it.each([["admin", "insights"], ["operator", "operation"]] as const)("keeps tracking operations behind the %s scope", async (role, path) => {
  const request = vi.fn().mockImplementation(async () => Response.json({ simulated: true }));
  vi.stubGlobal("fetch", request);
  await operationApi.tracking("token", role, "shop", "turn/1");
  await operationApi.simulateTracking("token", role, "shop", "turn/1");
  await operationApi.trackingLink("token", role, "shop", "turn/1");
  const base = "/turnos/businesses/shop/" + path + "/tickets/turn%2F1/tracking";
  expect(request.mock.calls.map(([url]) => url)).toEqual(["", "/simulate", "/link"].map(s => expect.stringContaining(base + s)));
  expect(request.mock.calls.map(([, init]) => init.method)).toEqual(["GET", "POST", "POST"]);
  expect(request.mock.calls.every(([, init]) => init.headers.Authorization === "Bearer token")).toBe(true);
});

it("keeps one copy when a ticket finishes during a board read", async () => {
  const serving = { id: "1", status: "attending" };
  const completed = { id: "1", status: "completed" };
  const waiting = { id: "2", status: "waiting" };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ items: [serving, waiting], total: 2 }))
    .mockResolvedValueOnce(Response.json({ items: [completed] }))
    .mockResolvedValueOnce(Response.json({ ticket: serving }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await loadQueueBoard("token", "admin", "shop", "queue", "manual")).toEqual({
    mode: "manual", waiting: [waiting], attending: [], current: null, completed: [completed], automatic: null,
  });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it.each([["admin", "insights"], ["operator", "operation"]] as const)("requests only the selected queue's current ticket for %s", async (role, path) => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ ticket: { id: "one" } }))
    .mockResolvedValueOnce(Response.json({ ticket: null }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(operationApi.current("token", role, "shop", "first")).resolves.toEqual({ id: "one" });
  await expect(operationApi.current("token", role, "shop", "second")).resolves.toBeNull();
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["first", "second"].map(queueId =>
    expect.stringContaining(`/turnos/businesses/shop/${path}/tickets/current?queueId=${queueId}`),
  ));
});

it("includes the real end of long manual queues and does not duplicate cards between pages", async () => {
  const items = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ items, total: 101 }))
    .mockResolvedValueOnce(Response.json({ items: [items[99], { id: "100" }], total: 101 }));
  vi.stubGlobal("fetch", fetchMock);
  const result = await loadBoardTickets("token", "admin", "shop", "queue", "manual");
  expect(result).toHaveLength(101);
  expect(result.at(-1)?.id).toBe("100");
  expect(fetchMock.mock.calls[1][0]).toContain("page=2");
});

it.each([
  ["admin", "insights", "next"],
  ["operator", "operation", null],
] as const)("sends the target position to the %s route", async (role, path, beforeTicketId) => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ moved: true }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(operationApi.move("token", role, "shop", "turn/1", beforeTicketId)).resolves.toEqual({ moved: true });
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining(`/turnos/businesses/shop/${path}/tickets/turn%2F1/move`),
    expect.objectContaining({
      method: "POST", body: JSON.stringify({ beforeTicketId }),
      headers: expect.objectContaining({ Authorization: "Bearer token" }),
    }),
  );
});

it("uses the same dates and queue for statistics and the CSV and flags partial reports", async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(new Response("csv", { headers: { "X-Report-Truncated": "true" } }));
  vi.stubGlobal("fetch", request);
  const filters = { from: "2026-01-01", to: "2026-01-15", queueId: "a&b" };
  await operationApi.statistics("token", "shop", filters);
  const report = await operationApi.report("token", "shop", filters);
  expect(report.truncated).toBe(true);
  expect(await report.blob.text()).toBe("csv");
  expect(request.mock.calls.map(([url]) => url)).toEqual(["statistics", "tickets.csv"].map(path =>
    expect.stringContaining("/businesses/shop/insights/" + path + "?from=2026-01-01&to=2026-01-15&queueId=a%26b"),
  ));
});
