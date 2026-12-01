import { AccessError, adminAccessStore, type AccessErrorKind } from "@/modules/business-access/public";
import type { Settings, SetupState, Step } from "./configuration";

const baseUrl = (import.meta.env.VITE_AGENDAMIENTO_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/agendamiento";

const errorKinds: Record<number, AccessErrorKind> = {
  400: "validation", 401: "session-expired", 403: "forbidden", 404: "not-found", 409: "validation",
};

async function request(businessId: string, method: "GET" | "PUT" | "POST", payload?: Settings & { revision: number; currentStep: Step }): Promise<SetupState> {
  const path = `/agendamiento/businesses/${encodeURIComponent(businessId)}${method === "POST" ? "/complete" : ""}`;
  return adminAccessStore.withToken(async (token) => {
    let response: Response;
    try {
      response = await fetch(baseUrl + path, {
        method,
        credentials: "include",
        headers: { Authorization: `Bearer ${token}`, ...(payload && { "Content-Type": "application/json" }) },
        body: payload && JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new AccessError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "network", null, "Agendamiento unavailable");
    }
    if (!response.ok) throw new AccessError(errorKinds[response.status] ?? "server", response.status, response.statusText);
    return response.json() as Promise<SetupState>;
  });
}

export const agendamientoApi = {
  get: (businessId: string) => request(businessId, "GET"),
  save: (businessId: string, revision: number, currentStep: Step, settings: Settings, complete: boolean) =>
    request(businessId, complete ? "POST" : "PUT", { ...settings, revision, currentStep }),
};
