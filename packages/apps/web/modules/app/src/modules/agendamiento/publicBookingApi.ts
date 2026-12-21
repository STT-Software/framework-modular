import type { Day, Professional, Rules } from "./configuration";

const baseUrl = (import.meta.env.VITE_AGENDAMIENTO_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/agendamiento";

export type BookingModality = Exclude<Rules["modality"], "both">;

export interface PublicCalendar {
  businessName: string;
  timezone: string;
  rules: Pick<Rules, "durationMinutes" | "modality">;
  professionals: (Omit<Professional, "availability"> & { days: Day[] })[];
}

export interface BookingRequest {
  professionalId: string;
  date: string;
  time: string;
  clientName: string;
  clientPhone: string;
  service: string;
  modality: BookingModality;
  notes?: string;
}

export interface BookingReceipt {
  id: string;
  professionalName: string;
  service: string;
  date: string;
  time: string;
  durationMinutes: Rules["durationMinutes"];
  modality: BookingModality;
  status: "pending";
  timezone: string;
}

export class PublicBookingError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

async function request<T>(businessId: string, suffix = "", payload?: BookingRequest, key?: string): Promise<T> {
  const path = `/agendamiento/public/${encodeURIComponent(businessId)}${suffix}`;
  const response = await fetch(baseUrl + path, {
    method: payload ? "POST" : "GET",
    credentials: "omit",
    cache: "no-store",
    headers: payload && { "Content-Type": "application/json", ...(key && { "Idempotency-Key": key }) },
    body: payload && JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new PublicBookingError(response.status, problem?.code ?? "");
  }
  return response.json();
}

export const publicBookingApi = {
  open: (businessId: string) => request<PublicCalendar>(businessId),
  slots: (businessId: string, professionalId: string, date: string) =>
    request<string[]>(businessId, "/slots?" + new URLSearchParams({ professionalId, date })),
  create: (businessId: string, payload: BookingRequest, key?: string) =>
    request<BookingReceipt>(businessId, "/appointments", payload, key),
};
