import { afterEach, describe, expect, it, vi } from "vitest";
import { adminAccessStore } from "@/modules/business-access";
import { businessSetupApi } from "../api/businessSetupApi";
import type { SetupState } from "../types";
import { businessSetupStore as store } from "./businessSetup.store";

describe("business setup navigation", () => {
  afterEach(() => {
    store.reset();
    vi.restoreAllMocks();
  });

  it("ignores a previous business request after a route change", async () => {
    vi.spyOn(adminAccessStore, "ensureSession").mockResolvedValue(true);
    vi.spyOn(adminAccessStore, "withToken").mockImplementation((call) => call("admin"));
    let finish!: (state: SetupState) => void;
    const request = new Promise<SetupState>((resolve) => { finish = resolve; });
    const get = vi.spyOn(businessSetupApi, "get").mockReturnValueOnce(request);
    const pending = store.load("previous");
    await vi.waitFor(() => expect(get).toHaveBeenCalledOnce());
    store.reset();
    vi.mocked(adminAccessStore.ensureSession).mockResolvedValue(false);
    await store.load("current");
    finish({ business: { id: "previous" } } as SetupState);
    await pending;
    expect(store.state).toBeNull();
    expect(store.status).toBe("signed-out");
    expect(store.businessId).toBe("current");
  });

  it("does not restore the previous session state after unmounting", async () => {
    vi.spyOn(adminAccessStore, "ensureSession").mockRejectedValue(new Error("offline"));
    const pending = store.load("previous");
    store.reset();
    await pending;
    expect(store.status).toBe("idle");
    expect(store.error).toBeNull();
  });
});
