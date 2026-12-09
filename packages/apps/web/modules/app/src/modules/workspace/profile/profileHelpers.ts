export const PROFILE_LANGUAGES = [
  { value: "es-CO", label: "Español (Colombia)" },
  { value: "es-MX", label: "Español (México)" },
  { value: "es-PE", label: "Español (Perú)" },
  { value: "es-ES", label: "Español (España)" },
] as const;

export const PROFILE_TIMEZONES = [
  { value: "America/Bogota", label: "(GMT-05:00) Bogotá" },
  { value: "America/Mexico_City", label: "(GMT-06:00) Ciudad de México" },
  { value: "America/Lima", label: "(GMT-05:00) Lima" },
  { value: "Europe/Madrid", label: "(GMT+01:00) Madrid" },
] as const;

export interface ProfilePreferences {
  language: string;
  timezone: string;
}

const PREFS_STORAGE_PREFIX = "ws_profile_prefs_";

export function profilePrefsStorageKey(accountId: string): string {
  return `${PREFS_STORAGE_PREFIX}${accountId}`;
}

export function detectDefaultTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (PROFILE_TIMEZONES.some((tz) => tz.value === resolved)) {
      return resolved;
    }
  } catch {
    // Fallback to default timezone.
  }
  return PROFILE_TIMEZONES[0].value;
}

export function loadProfilePreferences(accountId: string | null | undefined): ProfilePreferences {
  const defaults: ProfilePreferences = {
    language: PROFILE_LANGUAGES[0].value,
    timezone: detectDefaultTimezone(),
  };

  const normalizedId = accountId?.trim();
  if (!normalizedId || typeof localStorage === "undefined") {
    return defaults;
  }

  try {
    const raw = localStorage.getItem(profilePrefsStorageKey(normalizedId));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ProfilePreferences> | null;
    if (!parsed || typeof parsed !== "object") return defaults;

    const language = PROFILE_LANGUAGES.some((item) => item.value === parsed.language)
      ? (parsed.language as string)
      : defaults.language;
    const timezone = PROFILE_TIMEZONES.some((item) => item.value === parsed.timezone)
      ? (parsed.timezone as string)
      : defaults.timezone;

    return { language, timezone };
  } catch {
    return defaults;
  }
}

export function saveProfilePreferences(
  accountId: string | null | undefined,
  prefs: ProfilePreferences,
): void {
  const normalizedId = accountId?.trim();
  if (!normalizedId || typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(profilePrefsStorageKey(normalizedId), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/** Formats E.164 phone numbers cleanly for display (e.g. `+573001234567` → `+57 300 123 4567`). */
export function formatPhoneDisplay(phone: string | null | undefined): string | null {
  const cleaned = phone?.trim();
  if (!cleaned) return null;

  const knownCountry = cleaned.match(/^(\+(?:1|34|51|52|54|56|57))(\d{3})(\d{3})(\d{3,4})$/);
  if (knownCountry) {
    return `${knownCountry[1]} ${knownCountry[2]} ${knownCountry[3]} ${knownCountry[4]}`;
  }

  const generic = cleaned.match(/^(\+\d{1,3}?)(\d{3})(\d{3})(\d{4})$/);
  if (generic) {
    return `${generic[1]} ${generic[2]} ${generic[3]} ${generic[4]}`;
  }

  return cleaned;
}

/** Produces a concise browser + OS label from `navigator.userAgent` (e.g. `Edge en Windows`). */
export function parseBrowserDevice(userAgent: string): string {
  const ua = userAgent || "";

  let browser = "Navegador web";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  let os = "";
  if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return os ? `${browser} en ${os}` : browser;
}
