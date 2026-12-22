import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogApi, catalogImageUrl, PedidosOperationApiError, type CatalogWorkspace } from "../api/pedidosOperationApi";
import { CatalogStore } from "./stores/CatalogStore";
import { OrdersStore } from "./stores/OrdersStore";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Server-backed catalog", () => {
  const withToken = <T>(call: (token: string) => Promise<T>) => call("test-token");

  const empty: CatalogWorkspace = {
    version: 0, draftVersion: 0, products: [], draftProducts: [], files: [], folders: ["General", "Productos", "Promociones"],
  };
  const input = { name: "Coffee", price: 25000.15, description: "", available: true, category: "Drinks" };

  function fixture() {
    let state = empty;
    vi.spyOn(catalogApi, "get").mockImplementation(async () => state);
    const draft = vi.spyOn(catalogApi, "saveDraft").mockImplementation(async (_, __, body) => {
      expect(body.draftVersion).toBe(state.draftVersion);
      state = { ...state, draftVersion: state.draftVersion + 1, draftProducts: body.products, folders: body.folders };
      return state;
    });
    const publish = vi.spyOn(catalogApi, "publish").mockImplementation(async (_, __, body) => {
      state = { ...state, version: body.version + 1, draftVersion: body.draftVersion + 1, products: body.products };
      return state;
    });
    return { draft, publish, store: new CatalogStore("biz", "food", withToken) };
  }

  it("persists every edit and folder without catalog storage or implicit samples", async () => {
    const storage = { getItem: vi.fn(), setItem: vi.fn() };
    vi.stubGlobal("window", { localStorage: storage });
    const { store, draft, publish } = fixture();
    await store.load();
    expect(store.products).toEqual([]);
    expect(store.hasPendingChanges).toBe(false);
    await store.addFolder("Summer");
    expect(store.hasPendingChanges).toBe(false);
    await store.addProduct(input);
    expect(store.products[0].price).toBe(25000.15);
    const id = store.products[0].id;
    await store.updateProduct(id, { price: 25000.45 });
    await store.toggleAvailable(id);
    store.applyProfile("fashion");
    expect(store.products).toHaveLength(1);
    expect(store.salesProducts).toEqual([]);
    const other = new CatalogStore("biz", "general", withToken);
    await other.load();
    expect(other.folders).toContain("Summer");
    expect(other.products[0]).toMatchObject({ id, price: 25000.45, available: false });
    expect(other.hasPendingChanges).toBe(true);
    await store.deleteProduct(id);
    expect(draft).toHaveBeenCalledTimes(5);
    expect(store.hasPendingChanges).toBe(false);
    await store.loadDemoProducts();
    expect(store.products).toHaveLength(6);
    await store.loadDemoProducts();
    expect(draft).toHaveBeenCalledTimes(6);
    expect(publish).not.toHaveBeenCalled();
    await store.bulkImport([input, { ...input, name: "Tea" }]);
    expect(draft).toHaveBeenCalledTimes(7);
    expect(store.products).toHaveLength(8);
    expect(JSON.stringify(draft.mock.calls)).not.toContain("data:");
    expect(await store.saveAndPublish()).toBe(true);
    expect(publish).toHaveBeenCalledWith("biz", "test-token", { version: 0, draftVersion: 7, products: store.products });
    expect(store.version).toBe(1);
    expect(store.hasPendingChanges).toBe(false);
    expect(store.publishedSuccess).toBe(true);
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("uses only available publications for sales and prefixes file URLs without changing the draft", async () => {
    const { store } = fixture();
    const url = "/pedidos/storefront/biz/files/photo";
    await store.load();
    await store.addProduct({ ...input, image: url, gallery: [url] });
    expect(store.salesProducts).toEqual([]);
    await store.saveAndPublish();
    await store.toggleAvailable(store.products[0].id);
    expect(store.products[0].image).toBe(url);
    expect(store.salesProducts).toMatchObject([{ image: catalogImageUrl(url), gallery: [catalogImageUrl(url)] }]);
    await store.saveAndPublish();
    expect(store.salesProducts).toEqual([]);
  });

  it("blocks stale edits until an explicit reload and retains unpublished changes after a publish failure", async () => {
    const { store, draft, publish } = fixture();
    await store.load();
    await store.addProduct(input);
    publish.mockRejectedValueOnce(new Error("offline"));
    expect(await store.saveAndPublish()).toBe(false);
    expect(store.hasPendingChanges).toBe(true);
    draft.mockRejectedValueOnce(new PedidosOperationApiError("validation", 409, "conflict", {}, "concurrent-change"));
    expect(await store.deleteProduct(store.products[0].id)).toBe(false);
    expect(store.products).toHaveLength(1);
    expect(store.alertBanner?.message).toContain("Recarga");
    expect(await store.saveAndPublish()).toBe(false);
    expect(publish).toHaveBeenCalledTimes(1);
    await store.load();
    expect(store.canEdit).toBe(true);
  });

  it("uploads multipart bytes, uses authenticated previews and deletes a file without writing storage", async () => {
    const storage = { setItem: vi.fn() };
    vi.stubGlobal("window", { localStorage: storage });
    const file = new File(["photo"], "coffee.png", { type: "image/png" });
    const entry = { id: "id", url: "/pedidos/storefront/biz/files/id", folder: "General", name: file.name };
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(empty)).mockResolvedValueOnce(Response.json(entry))
      .mockResolvedValueOnce(new Response(file)).mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const store = new CatalogStore("biz", "food", withToken);
    await store.load();
    expect(await store.addFile(file, "General")).toBe(true);
    const [url, init] = fetch.mock.calls[1];
    expect(url).toContain("/businesses/biz/catalog/files");
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get("folder")).toBe("General");
    expect(await init.body.get("file").text()).toBe("photo");
    expect(init.headers["Content-Type"]).toBeUndefined();
    expect(store.fileLibrary[0].url).toBe(entry.url);
    expect(catalogImageUrl(entry.url)).toContain("/api/pedidos/pedidos/storefront/biz/files/id");
    expect(await (await store.fileBlob("id")).text()).toBe("photo");
    expect(fetch.mock.calls[2][1].headers.Authorization).toBe("Bearer test-token");
    expect(await store.deleteFile("id")).toBe(true);
    expect(fetch.mock.calls[3][1].method).toBe("DELETE");
    expect(store.fileLibrary).toEqual([]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

it("replaces the columns array on creation and rename", async () => {
  const store = new OrdersStore("column-test");
  const original = store.columns;
  expect((await store.addColumn("Custom")).ok).toBe(true);
  const added = store.columns;
  expect(added).not.toBe(original);
  expect((await store.renameColumn(added[added.length - 1].id, "Renamed")).ok).toBe(true);
  expect(store.columns).not.toBe(added);
  expect(added[added.length - 1].label).toBe("Custom");
});
