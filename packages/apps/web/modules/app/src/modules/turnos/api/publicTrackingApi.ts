import type { TrackingSnapshot } from "../operation/types";

const base = (import.meta.env.VITE_TURNOS_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/turnos";
export interface CustomerTracking {
  businessName: string;
  snapshot: TrackingSnapshot;
}

export async function readTracking(token: string, signal: AbortSignal): Promise<CustomerTracking | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const response = await fetch(`${base}/turnos/tracking/${encodeURIComponent(token)}`, {
    credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Tracking unavailable");
  return response.json();
}
