import { useMemo, useSyncExternalStore } from "react";

export const PROFILE_LANGUAGES = [
  { value: "es-CO", label: "Español (Colombia)" },
  { value: "es-MX", label: "Español (México)" },
  { value: "es-PE", label: "Español (Perú)" },
  { value: "es-ES", label: "Español (España)" },
] as const;

export const PROFILE_TIMEZONES = [
  { value: "America/Bogota", label: "Bogotá" },
  { value: "America/Mexico_City", label: "Ciudad de México" },
  { value: "America/Lima", label: "Lima" },
  { value: "Europe/Madrid", label: "Madrid" },
] as const;

export interface ProfilePreferences {
  language: string;
  timezone: string;
}

const PREFERENCE_EVENT = "necto:profile-preferences";

function profilePrefsStorageKey(accountId: string): string {
  return `ws_profile_prefs_${accountId}`;
}

function detectDefaultTimezone(): string {
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return PROFILE_TIMEZONES.find(({ value }) => value === localZone)?.value ?? PROFILE_TIMEZONES[0].value;
}

function readPreferences(accountId: string | null | undefined): string | null {
  const id = accountId?.trim();
  try {
    return id ? localStorage.getItem(profilePrefsStorageKey(id)) : null;
  } catch {
    return null;
  }
}

function parsePreferences(raw: string | null): ProfilePreferences {
  let stored: Partial<ProfilePreferences> | null = null;
  try {
    if (raw) stored = JSON.parse(raw);
  } catch {
    // Invalid records use the same defaults as a new account.
  }
  return {
    language: PROFILE_LANGUAGES.find(({ value }) => value === stored?.language)?.value ?? "es-CO",
    timezone: PROFILE_TIMEZONES.find(({ value }) => value === stored?.timezone)?.value ?? detectDefaultTimezone(),
  };
}

export function loadProfilePreferences(accountId: string | null | undefined): ProfilePreferences {
  return parsePreferences(readPreferences(accountId));
}

export function saveProfilePreferences(accountId: string | null | undefined, prefs: ProfilePreferences): boolean {
  const id = accountId?.trim();
  if (!id) return false;
  try {
    localStorage.setItem(profilePrefsStorageKey(id), JSON.stringify(prefs));
  } catch {
    return false;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PREFERENCE_EVENT));
  return true;
}

function subscribe(notify: () => void): () => void {
  window.addEventListener("storage", notify);
  window.addEventListener(PREFERENCE_EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(PREFERENCE_EVENT, notify);
  };
}

/** Keeps mounted views in sync with saves from this tab and storage changes from other tabs. */
export function useProfilePreferences(accountId: string | null | undefined): ProfilePreferences {
  const raw = useSyncExternalStore(subscribe, () => readPreferences(accountId), () => null);
  return useMemo(() => parsePreferences(raw), [raw]);
}
