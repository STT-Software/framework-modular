import { makeAutoObservable } from "mobx";
import { legalDocuments } from "../documents/legalDocuments";

export const COOKIE_CONSENT_COOKIE_NAME = "necto_cookie_consent";
export const COOKIE_CONSENT_STORAGE_KEY = "necto:cookie-consent";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 180 days

/**
 * Testing mode flag: while true, the cookie notice opens on every page load so QA can
 * review and test the banner and preference flows without clearing browser storage.
 * Set to false before production release to respect the persisted user choice on reload.
 */
export const COOKIE_CONSENT_ALWAYS_SHOW_ON_LOAD = true;

export type CookieBannerView = "summary" | "customize";

export interface CookieConsentRecord {
  version: string;
  essential: true;
  preferences: boolean;
  updatedAt: string;
}

const COOKIES_POLICY_VERSION =
  legalDocuments.find((doc) => doc.id === "cookies")?.version ?? "1.0";

function parseConsent(raw: string | null): CookieConsentRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentRecord>;
    if (
      typeof parsed.version !== "string" ||
      typeof parsed.preferences !== "boolean" ||
      typeof parsed.updatedAt !== "string"
    ) {
      return null;
    }
    return {
      version: parsed.version,
      essential: true,
      preferences: parsed.preferences,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const pairs = document.cookie ? document.cookie.split("; ") : [];
  const prefix = `${name}=`;
  for (const pair of pairs) {
    if (pair.startsWith(prefix)) {
      try {
        return decodeURIComponent(pair.slice(prefix.length));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function readPersistedConsent(): CookieConsentRecord | null {
  const fromCookie = parseConsent(readBrowserCookie(COOKIE_CONSENT_COOKIE_NAME));
  if (fromCookie) return fromCookie;

  if (typeof window === "undefined") return null;
  try {
    return parseConsent(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

function writePersistedConsent(record: CookieConsentRecord): void {
  const serialized = JSON.stringify(record);

  if (typeof document !== "undefined") {
    const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_CONSENT_COOKIE_NAME}=${encodeURIComponent(serialized)}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota or restricted storage errors.
    }
  }
}

export class CookieConsentStore {
  consent: CookieConsentRecord | null = null;
  bannerOpen = true;
  view: CookieBannerView = "summary";
  detailsExpanded = false;
  readonly alwaysShowOnLoad: boolean;
  readonly policyVersion = COOKIES_POLICY_VERSION;

  constructor(options?: { alwaysShowOnLoad?: boolean }) {
    this.alwaysShowOnLoad = options?.alwaysShowOnLoad ?? COOKIE_CONSENT_ALWAYS_SHOW_ON_LOAD;
    makeAutoObservable(this);
    this.hydrate();
  }

  get preferencesEnabled(): boolean {
    return this.consent?.preferences ?? true;
  }

  get hasDecisionForCurrentVersion(): boolean {
    return this.consent !== null && this.consent.version === this.policyVersion;
  }

  hydrate(): void {
    this.consent = readPersistedConsent();
    this.bannerOpen = this.alwaysShowOnLoad || !this.hasDecisionForCurrentVersion;
    this.view = "summary";
    this.detailsExpanded = false;
  }

  acceptAll(): void {
    this.commit(true);
  }

  rejectOptional(): void {
    this.commit(false);
  }

  savePreferences(preferences: boolean): void {
    this.commit(preferences);
  }

  /** Opens the single floating card directly in the "customize" view (used from the banner or /cookies). */
  openPreferences(): void {
    this.bannerOpen = true;
    this.view = "customize";
  }

  backToSummary(): void {
    this.view = "summary";
    this.detailsExpanded = false;
  }

  toggleDetails(): void {
    this.detailsExpanded = !this.detailsExpanded;
  }

  private commit(preferences: boolean): void {
    const record: CookieConsentRecord = {
      version: this.policyVersion,
      essential: true,
      preferences,
      updatedAt: new Date().toISOString(),
    };
    this.consent = record;
    this.bannerOpen = false;
    this.view = "summary";
    this.detailsExpanded = false;
    writePersistedConsent(record);
  }
}

export const cookieConsentStore = new CookieConsentStore();
