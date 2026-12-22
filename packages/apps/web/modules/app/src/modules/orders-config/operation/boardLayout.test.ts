import { afterEach, expect, it, vi } from "vitest";
import { type OrderBoardLayout } from "../api/pedidosOperationApi";
import { DEFAULT_ACTIVE_COLUMNS, nextStageFor } from "./domain/order";
import { OrdersStore } from "./stores/OrdersStore";

afterEach(() => vi.unstubAllGlobals());

const extra = { id: "col_check", label: "Revisión", color: "#abcdef", isDefault: false };
const shared = {
  version: 4,
  columns: [extra, ...DEFAULT_ACTIVE_COLUMNS.map(column =>
    column.id === "preparing" ? { ...column, label: "Taller" } : column,
  )],
};

function workspace(boardLayout: OrderBoardLayout | null, role = "admin") {
  return Response.json({
    actor: { role, stages: ["dispatch"] },
    policy: { profile: "food", modalities: [], carriers: [], paymentMethods: [], allowedOrderPaymentMethods: [] },
    boardLayout, modalities: [], orders: [], addresses: [], journal: [],
  });
}

function setup(layout: OrderBoardLayout | null, role: "operator" | "admin" = "admin") {
  const storage = { getItem: vi.fn(), setItem: vi.fn() };
  vi.stubGlobal("window", { localStorage: storage });
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(workspace(layout, role));
  vi.stubGlobal("fetch", fetch);
  const store = new OrdersStore("business", "general", { role, getToken: () => "token" });
  return { store, fetch, storage };
}

it("uses the shared layout for both roles and protects customized names from profile changes", async () => {
  for (const role of ["admin", "operator"] as const) {
    const { store, fetch, storage } = setup(shared, role);
    await store.loadFromServer();
    store.applyProfileLabels("fashion");
    expect(store.boardLayoutVersion).toBe(4);
    expect(store.columns).toEqual(shared.columns);
    if (role === "operator") {
      expect((await store.renameColumn("ready", "Test")).ok).toBe(false);
      expect((await store.deleteColumn(extra.id)).ok).toBe(false);
    }
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  }
});

it("starts with the active policy labels, saves all four actions and prevents overlapping requests", async () => {
  const { store, fetch, storage } = setup(null);
  await store.loadFromServer();
  expect(store.boardLayoutVersion).toBe(0);
  expect(store.columns.find(column => column.id === "preparing")?.label).toBe("En cocina");
  fetch.mockImplementation(async (url, init) => {
    expect(url).toMatch(/\/businesses\/business\/operation\/admin\/board-layout$/);
    expect(init?.method).toBe("PUT");
    const { expectedVersion, columns } = JSON.parse(String(init?.body));
    return Response.json({ version: expectedVersion + 1, columns });
  });
  const pending = store.addColumn("  Revisión  ", extra.color);
  expect(store.savingBoardLayout).toBe(true);
  expect(store.columns).toHaveLength(5);
  expect((await store.addColumn("Duplicate")).ok).toBe(false);
  expect((await pending).ok).toBe(true);
  const id = store.columns[5].id;
  expect(id).toMatch(/^col_[a-z0-9_-]{1,48}$/);
  expect(store.columns[5]).toEqual({ ...extra, id });
  expect((await store.addColumn("REVISION")).ok).toBe(false);
  expect((await store.renameColumn(id, "Control", "#112233")).ok).toBe(true);
  expect((await store.moveColumn(id, "left")).ok).toBe(true);
  expect(store.columns[4]).toEqual({ id, label: "Control", isDefault: false, color: "#112233" });
  expect((await store.deleteColumn("new")).ok).toBe(false);
  expect((await store.deleteColumn(id)).ok).toBe(true);
  expect(store.columns).toHaveLength(5);
  expect(fetch.mock.calls.slice(1).map(([, init]) => JSON.parse(String(init?.body)).expectedVersion)).toEqual([0, 1, 2, 3]);
  expect(store.boardLayoutVersion).toBe(4);
  expect(store.savingBoardLayout).toBe(false);
  expect(storage.setItem).not.toHaveBeenCalled();
});

it("reloads the winning version on conflict without replaying the rejected edit", async () => {
  const { store, fetch } = setup(null);
  await store.loadFromServer();
  fetch.mockResolvedValueOnce(Response.json({ code: "concurrent-change" }, { status: 409 }))
    .mockResolvedValueOnce(workspace(shared));
  const result = await store.renameColumn("ready", "Test");
  expect(result.ok).toBe(false);
  expect(result.error).toContain("Revisa las columnas");
  expect(store.boardLayoutVersion).toBe(4);
  expect(store.columns).toEqual(shared.columns);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(store.savingBoardLayout).toBe(false);
});

it("keeps local edits in memory and never changes the fulfillment sequence based on visual order", async () => {
  const storage = { getItem: vi.fn(), setItem: vi.fn() };
  vi.stubGlobal("window", { localStorage: storage });
  const store = new OrdersStore("local", "general");
  await store.addColumn("Control");
  await store.moveColumn("new", "right");
  expect(nextStageFor("new", store.columns)).toBe("confirmed");
  expect(nextStageFor("in_transit", store.columns)).toBe("delivered");
  expect(store.columns).toHaveLength(6);
  expect(new OrdersStore("local", "general").columns).toEqual(DEFAULT_ACTIVE_COLUMNS);
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.getItem.mock.calls.every(([key]) => !key.includes(".columns."))).toBe(true);
});
