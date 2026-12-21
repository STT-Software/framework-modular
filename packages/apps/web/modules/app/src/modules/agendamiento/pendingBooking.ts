import type { BookingRequest } from "./publicBookingApi";

export type PendingBooking = Pick<BookingRequest, "professionalId" | "date" | "time" | "modality"> & {
  key: string;
  fingerprint: string;
};

const storageKey = (businessId: string) => `agendamiento:pending-booking:${businessId}`;

export function savePendingBooking(businessId: string, pending: PendingBooking | null) {
  try {
    if (pending?.fingerprint) sessionStorage.setItem(storageKey(businessId), JSON.stringify(pending));
    else sessionStorage.removeItem(storageKey(businessId));
  } catch {
    // The store can still retry in memory if browser storage is disabled.
  }
}

export function readPendingBooking(businessId: string): PendingBooking | null {
  try {
    const raw = sessionStorage.getItem(storageKey(businessId));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (typeof value?.key === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(value.key) &&
        typeof value.fingerprint === "string" && /^[a-f0-9]{64}$/.test(value.fingerprint) &&
        typeof value.professionalId === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value.date) &&
        /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value.time) && ["in_person", "virtual"].includes(value.modality)) {
      return value;
    }
  } catch {
    // Ignore unavailable or malformed session storage.
  }
  savePendingBooking(businessId, null);
  return null;
}

export async function prepareBooking(request: BookingRequest, current: PendingBooking | null): Promise<PendingBooking> {
  // Only the schedule and a digest survive a reload. Never persist contact details, service or notes.
  const { professionalId, date, time, modality } = request;
  if (!crypto.subtle) {
    // HTTP development origins may only support getRandomValues. Keep retries in memory there.
    if (current) return current;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    return { key, fingerprint: "", professionalId, date, time, modality };
  }
  const bytes = new TextEncoder().encode(JSON.stringify(request));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  if (current?.fingerprint === fingerprint) return current;
  return { key: crypto.randomUUID(), fingerprint, professionalId, date, time, modality };
}
