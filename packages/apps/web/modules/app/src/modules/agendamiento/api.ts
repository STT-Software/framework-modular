import { AccessError, adminAccessStore, type AccessErrorKind } from "@/modules/business-access/public";
import type { Settings, SetupState, Step } from "./configuration";

const baseUrl = (import.meta.env.VITE_AGENDAMIENTO_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/agendamiento";

const errorKinds: Record<number, AccessErrorKind> = {
  400: "validation", 401: "session-expired", 403: "forbidden", 404: "not-found", 409: "validation",
};

export class AgendaApiError extends AccessError {
  constructor(status: number, readonly code: string, readonly fields: Record<string, string[]> = {}) {
    super(errorKinds[status] ?? "server", status, code);
  }
}

export async function agendaRequest<T>(businessId: string, suffix = "", method: "GET" | "PUT" | "POST" | "PATCH" = "GET", payload?: unknown): Promise<T> {
  const path = `/agendamiento/businesses/${encodeURIComponent(businessId)}${suffix}`;
  return adminAccessStore.withToken(async (token) => {
    let response: Response;
    try {
      response = await fetch(baseUrl + path, {
        method,
        credentials: "include",
        headers: { Authorization: `Bearer ${token}`, ...(payload !== undefined ? { "Content-Type": "application/json" } : {}) },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new AccessError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "network", null, "Agendamiento unavailable");
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => null) as { code?: string; fields?: Record<string, string[]> } | null;
      throw new AgendaApiError(response.status, problem?.code ?? "", problem?.fields);
    }
    return response.json() as Promise<T>;
  });
}

export const agendamientoApi = {
  get: (businessId: string) => agendaRequest<SetupState>(businessId),
  save: (businessId: string, revision: number, currentStep: Step, settings: Settings, complete: boolean) =>
    agendaRequest<SetupState>(businessId, complete ? "/complete" : "", complete ? "POST" : "PUT", { ...settings, revision, currentStep }),
};
