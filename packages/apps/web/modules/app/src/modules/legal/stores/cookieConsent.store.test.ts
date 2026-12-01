import { beforeEach, describe, expect, it } from "vitest";
import {
  COOKIE_CONSENT_COOKIE_NAME,
  COOKIE_CONSENT_STORAGE_KEY,
  CookieConsentStore,
} from "./cookieConsent.store";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

describe("CookieConsentStore", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: storage,
        location: { protocol: "http:" },
      },
      configurable: true,
      writable: true,
    });
    let cookieJar = "";
    Object.defineProperty(globalThis, "document", {
      value: {
        get cookie() {
          return cookieJar;
        },
        set cookie(value: string) {
          const [pair] = value.split(";");
          cookieJar = pair;
        },
      },
      configurable: true,
      writable: true,
    });
  });

  it("opens the banner on load and persists accepted preferences", () => {
    const store = new CookieConsentStore({ alwaysShowOnLoad: false });
    expect(store.bannerOpen).toBe(true);
    expect(store.view).toBe("summary");

    store.acceptAll();

    expect(store.bannerOpen).toBe(false);
    expect(store.consent?.essential).toBe(true);
    expect(store.consent?.preferences).toBe(true);
    expect(storage.getItem(COOKIE_CONSENT_STORAGE_KEY)).toContain('"preferences":true');
    expect(document.cookie).toContain(`${COOKIE_CONSENT_COOKIE_NAME}=`);
  });

  it("switches in-place between summary, customize, and expanded details", () => {
    const store = new CookieConsentStore({ alwaysShowOnLoad: false });
    store.openPreferences();
    expect(store.view).toBe("customize");
    expect(store.detailsExpanded).toBe(false);

    store.toggleDetails();
    expect(store.detailsExpanded).toBe(true);

    store.savePreferences(false);
    expect(store.bannerOpen).toBe(false);
    expect(store.consent?.preferences).toBe(false);
    expect(store.view).toBe("summary");
    expect(store.detailsExpanded).toBe(false);
  });

  it("re-opens the banner on every load while alwaysShowOnLoad testing mode is enabled", () => {
    const first = new CookieConsentStore({ alwaysShowOnLoad: true });
    first.acceptAll();
    expect(first.bannerOpen).toBe(false);

    const reloaded = new CookieConsentStore({ alwaysShowOnLoad: true });
    expect(reloaded.bannerOpen).toBe(true);
    expect(reloaded.consent?.preferences).toBe(true);
  });
});
