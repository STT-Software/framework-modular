import { afterEach, describe, expect, it, vi } from "vitest";
import type { CarrierConfig } from "../../types";
import { OrdersStore } from "../stores/OrdersStore";
import { carrierPreferencesFromPolicy, getDefaultCarrier, getEnabledCarriers, getFavoriteCarrier } from "./carrierSelection";

const carriers: CarrierConfig[] = [
  { id: "servientrega", name: "Servientrega", enabled: false, isDefault: true },
  { id: "tcc", name: "TCC", enabled: true, isDefault: false },
  { id: "domina", name: "Domina", enabled: true, isDefault: true },
];

afterEach(() => vi.unstubAllGlobals());

describe("published carrier preferences", () => {
  it("uses only enabled carriers and respects the own courier flag and the active favorite", () => {
    const prefs = carrierPreferencesFromPolicy({ carriers, hasOwnCourier: true });
    expect(prefs.enabledIds).toEqual(["propio", "tcc", "domina"]);
    expect(getFavoriteCarrier(prefs)?.name).toBe("Domina");
    expect(getDefaultCarrier(prefs)?.name).toBe("Domina");

    const noFavorite = carrierPreferencesFromPolicy({ carriers: carriers.slice(0, 2), hasOwnCourier: false });
    expect(getFavoriteCarrier(noFavorite)).toBeNull();
    expect(getDefaultCarrier(noFavorite)?.name).toBe("TCC");
  });

  it("never falls back to the directory when no carrier is enabled", () => {
    const prefs = carrierPreferencesFromPolicy({ carriers: [], hasOwnCourier: false });
    expect(getEnabledCarriers(prefs)).toEqual([]);
    expect(getDefaultCarrier(prefs)).toBeNull();
    expect(getFavoriteCarrier(prefs)).toBeNull();
    const own = carrierPreferencesFromPolicy({ carriers: [], hasOwnCourier: true });
    expect(getDefaultCarrier(own)?.id).toBe("propio");
    expect(getFavoriteCarrier(own)).toBeNull();
  });

  it.each(["admin", "operator"] as const)("refreshes the %s workspace without reading or writing local carrier preferences", async role => {
    const prefix = ["necto", "pedidos", "carriers", ""].join(".");
    const storage = {
      getItem: vi.fn((key: string) => key.startsWith(prefix) ? JSON.stringify({ enabledIds: ["envia"], favoriteId: "envia" }) : null),
      setItem: vi.fn((_key: string, _value: string) => undefined),
      removeItem: vi.fn((_key: string) => undefined),
    };
    vi.stubGlobal("window", { localStorage: storage });
    vi.stubGlobal("localStorage", storage);
    const response = (hasOwnCourier: boolean, published: CarrierConfig[]) => Response.json({
      actor: { role, stages: ["dispatch"] }, orders: [], addresses: [], journal: [], modalities: ["delivery"],
      fulfillment: { hasOwnCourier: true, carriers: [] },
      policy: {
        hasOwnCourier, carriers: published, modalities: ["delivery"], usingPublishedSnapshot: true,
        paymentMethods: [], allowedOrderPaymentMethods: [],
      },
    });
    const fetch = vi.fn()
      .mockResolvedValueOnce(response(false, carriers))
      .mockResolvedValueOnce(response(true, []))
      .mockResolvedValueOnce(response(false, []));
    vi.stubGlobal("fetch", fetch);
    const store = new OrdersStore("shop", "food", { role, getToken: () => "token" });
    expect(store.effectiveCarrierPreferences).toEqual({ enabledIds: [], favoriteId: null });
    await store.loadFromServer();
    expect(fetch.mock.calls[0][0]).toContain("/businesses/shop/operation/" + role);
    expect(store.effectiveCarrierPreferences).toEqual({ enabledIds: ["tcc", "domina"], favoriteId: "domina" });
    expect(store.enabledCarriers.map(item => item.name)).toEqual(["TCC", "Domina"]);
    expect(store.favoriteCarrier?.id).toBe("domina");
    expect(store.defaultCarrier?.id).toBe("domina");
    await store.loadFromServer();
    expect(store.enabledCarriers.map(item => item.id)).toEqual(["propio"]);
    expect(store.favoriteCarrier).toBeNull();
    expect(store.defaultCarrier?.id).toBe("propio");
    await store.loadFromServer();
    expect(store.enabledCarriers).toEqual([]);
    expect(store.defaultCarrier).toBeNull();
    for (const method of Object.values(storage)) {
      expect(method.mock.calls.filter(([key]) => key.startsWith(prefix))).toEqual([]);
    }
  });
});
