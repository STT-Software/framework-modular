import { afterEach, describe, expect, it, vi } from "vitest";
import { loadProfilePreferences, saveProfilePreferences } from "@/modules/super-admin-auth";
import {
  formatPhoneDisplay,
  parseBrowserDevice,
} from "./profileHelpers";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("profileHelpers", () => {
  it("formats E.164 phone numbers cleanly and returns null for empty input", () => {
    expect(formatPhoneDisplay("+573001234567")).toBe("+57 300 123 4567");
    expect(formatPhoneDisplay("+525512345678")).toBe("+52 551 234 5678");
    expect(formatPhoneDisplay("  ")).toBeNull();
    expect(formatPhoneDisplay(null)).toBeNull();
  });

  it("detects browser and OS labels from user agents", () => {
    expect(
      parseBrowserDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
      ),
    ).toBe("Edge en Windows");
    expect(
      parseBrowserDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/121.0.0.0 Safari/537.36",
      ),
    ).toBe("Chrome en macOS");
    expect(parseBrowserDevice("")).toBe("Navegador web");
  });

  it("persists language and timezone preferences per account safely", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);

    expect(saveProfilePreferences("admin-1", {
      language: "es-MX",
      timezone: "America/Mexico_City",
    })).toBe(true);
    expect(storage.getItem("ws_profile_prefs_admin-1")).toBeTruthy();

    expect(loadProfilePreferences("admin-1")).toEqual({
      language: "es-MX",
      timezone: "America/Mexico_City",
    });
    expect(loadProfilePreferences("admin-2").language).toBe("es-CO");
  });

  it("recovers malformed preferences and validates each field independently", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);
    const defaults = loadProfilePreferences(undefined);
    const key = "ws_profile_prefs_admin";
    storage.setItem(key, "{");
    expect(loadProfilePreferences("admin")).toEqual(defaults);
    storage.setItem(key, JSON.stringify({ language: "es-ES", timezone: "Unknown/City" }));
    expect(loadProfilePreferences("admin")).toEqual({ ...defaults, language: "es-ES" });
    storage.setItem(key, JSON.stringify({ language: "invalid", timezone: "Europe/Madrid" }));
    expect(loadProfilePreferences("admin")).toEqual({ ...defaults, timezone: "Europe/Madrid" });
  });

  it("reports failed writes without leaking preferences to another account", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);
    const prefs = { language: "es-PE", timezone: "America/Lima" };
    expect(saveProfilePreferences(" ", prefs)).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
    storage.setItem.mockImplementation(() => { throw new Error("Storage unavailable"); });
    expect(saveProfilePreferences("admin", prefs)).toBe(false);
    expect(loadProfilePreferences("admin").language).toBe("es-CO");
  });
});
