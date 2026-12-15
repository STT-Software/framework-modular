import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogApi } from "../api/pedidosOperationApi";
import { CatalogStore } from "./stores/CatalogStore";
import { OrdersStore } from "./stores/OrdersStore";

afterEach(() => vi.restoreAllMocks());

describe("Server-backed catalog", () => {
  const withToken = <T>(call: (token: string) => Promise<T>) => call("test-token");

  it("loads a published catalog even if it is empty and sends the last known version", async () => {
    vi.spyOn(catalogApi, "get").mockResolvedValue({ version: 3, products: [] });
    const publish = vi.spyOn(catalogApi, "publish").mockResolvedValue({ version: 4, products: [] });
    const store = new CatalogStore("empty-catalog", "food", withToken);
    await store.loadPublished();
    expect(store.products).toHaveLength(0);
    expect(await store.saveAndPublish()).toBe(true);
    expect(publish).toHaveBeenCalledWith("empty-catalog", "test-token", { version: 3, products: [] });
    expect(store.version).toBe(4);
  });

  it("keeps an unpublished edit dirty after a failed publication", async () => {
    vi.spyOn(catalogApi, "get").mockResolvedValue({ version: 1, products: [] });
    vi.spyOn(catalogApi, "publish").mockRejectedValue(new Error("Conflict"));
    const store = new CatalogStore("catalog-conflict", "food", withToken);
    await store.loadPublished();
    store.loadDemoProducts();
    expect(await store.saveAndPublish()).toBe(false);
    expect(store.hasPendingChanges).toBe(true);
    expect(store.publishedSuccess).toBe(false);
    expect(store.saving).toBe(false);
    expect(store.version).toBe(1);
  });
});

it("replaces the columns array on creation and rename", () => {
  const store = new OrdersStore("column-test");
  const original = store.columns;
  expect(store.addColumn("Custom").ok).toBe(true);
  const added = store.columns;
  expect(added).not.toBe(original);
  expect(store.renameColumn(added[added.length - 1].id, "Renamed").ok).toBe(true);
  expect(store.columns).not.toBe(added);
  expect(added[added.length - 1].label).toBe("Custom");
});
