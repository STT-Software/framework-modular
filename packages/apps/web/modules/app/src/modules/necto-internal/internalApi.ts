export interface BusinessSummary {
  id: string;
  name: string;
  category: string;
  active: boolean;
  baseReady: boolean;
  modules: { id: string; name: string; ready: boolean }[];
}

export interface ClientSummary {
  id: string;
  username: string;
  email: string;
  createdAt: string;
  onboardingCompleted: boolean;
  sources: readonly string[];
  sourceOther: string | null;
  businesses: BusinessSummary[];
}

export type CaseType = "general" | "access";

export type BusinessActionKind = "contact-email" | "business-administrator" | "transfer-ownership";

export interface SupportBusiness {
  id: string;
  name: string;
  active: boolean;
  version: number;
  contactEmail: string | null;
  administrator: { name: string; email: string };
}

interface BusinessActionBase {
  businessId: string;
  expectedVersion: number;
  reason: string;
}

export type BusinessActionDraft = BusinessActionBase & (
  | { kind: "contact-email"; email: string }
  | { kind: "business-administrator"; name: string; email: string }
  | { kind: "transfer-ownership"; newOwnerId: string; confirmName: string }
);

export type BusinessActionRequest = BusinessActionDraft & { operationId: string };

export interface AccountEmailRequest {
  newEmail: string;
  reason: string;
  operationId: string;
}

export interface AccountEmailConfirmation {
  code: string;
  operationId: string;
}

export interface PendingEmail extends AccountEmailRequest {
  previousEmail: string;
  requestedByUsername: string;
  requestedAt: string;
  expiresAt: string;
  resendAt: string;
  attemptsLeft: number;
}

export interface SupportCase {
  pendingEmail?: PendingEmail | null;
  id: string;
  clientId: string;
  type: CaseType;
  subject: string;
  status: "open" | "resolved";
  createdAt: string;
  updatedAt: string;
  pendingAction?: { operationId: string; kind: BusinessActionKind; businessId: string; at: string } | null;
  history: {
    at: string;
    actorUsername: string;
    kind: "opened" | "note" | "resolved" | "business-action" | "account-email-change";
    text: string;
    emailChange?: {
      operationId: string;
      from: string;
      to: string;
      reason: string;
      requestedAt: string;
      requestedByUsername: string;
      businessIds: string[];
    };
    action?: {
      operationId: string;
      kind: BusinessActionKind;
      businessId: string;
      businessName: string;
      from: string | null;
      to: string;
    };
  }[];
}

export interface DashboardData {
  localAccess: boolean;
  staff: { username: string; email: string };
  clients: ClientSummary[];
  cases: SupportCase[];
}

export interface NewCase {
  clientId: string;
  type: CaseType;
  subject: string;
  note: string;
}

const baseUrl = (import.meta.env.VITE_NECTO_INTERNAL_API_URL ?? "/api/necto-internal").replace(/\/$/, "");

export class InternalApiError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super(`Internal API request failed (${status})`);
  }
}

async function request<T>(
  path: string,
  token: string | null,
  options: { method?: "POST"; body?: object; signal?: AbortSignal } = {},
): Promise<T> {
  const { method, body, signal } = options;
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(`${baseUrl}/necto-internal${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok) {
    const error: { code?: string } | null = await response.json().catch(() => null);
    throw new InternalApiError(response.status, error?.code);
  }
  return response.json() as Promise<T>;
}

export const internalApi = {
  dashboard: (token: string | null, signal: AbortSignal) => request<DashboardData>("/dashboard", token, { signal }),
  createCase: (token: string | null, body: NewCase) => request<SupportCase>("/cases", token, { method: "POST", body }),
  addNote: (token: string | null, id: string, note: string) =>
    request<SupportCase>(`/cases/${encodeURIComponent(id)}/notes`, token, { method: "POST", body: { note } }),
  caseBusinesses: (token: string | null, id: string, signal: AbortSignal) =>
    request<{ businesses: SupportBusiness[] }>(`/cases/${encodeURIComponent(id)}/businesses`, token, { signal }),
  requestAccountEmail: (token: string | null, id: string, body: AccountEmailRequest) =>
    request<SupportCase>(`/cases/${encodeURIComponent(id)}/account-email-change/request`, token, { method: "POST", body }),
  confirmAccountEmail: (token: string | null, id: string, body: AccountEmailConfirmation) =>
    request<SupportCase>(`/cases/${encodeURIComponent(id)}/account-email-change/confirm`, token, { method: "POST", body }),
  businessAction: (token: string | null, id: string, action: BusinessActionRequest) =>
    request<SupportCase>(`/cases/${encodeURIComponent(id)}/business-actions`, token, { method: "POST", body: action }),
  retryBusinessAction: (token: string | null, id: string, operationId: string) =>
    request<SupportCase>(`/cases/${encodeURIComponent(id)}/business-actions/${encodeURIComponent(operationId)}/retry`, token, { method: "POST" }),
  resolve: (token: string | null, id: string) =>
    request<SupportCase>(`/cases/${encodeURIComponent(id)}/resolve`, token, { method: "POST" }),
};
