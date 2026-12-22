/**
 * Cliente HTTP de las rutas /business-access del backend (contrato en el README de packages/services/necto-api).
 * El administrador de un negocio entra sin contraseña: pide un código por correo y lo canjea por una sesión.
 *
 * La sesión vive en una cookie HttpOnly que pone el servidor (el navegador la envía solo: aquí nunca se lee). El
 * `accessToken` que devuelve el servidor es corto y se guarda solo en memoria.
 *
 * Por defecto llama a "/api/business-access", que el dev server de Vite redirige al backend quitando ese prefijo;
 * por eso cada ruta empieza por "/business-access" (el prefijo del controlador).
 * En otros entornos se define VITE_BUSINESS_ACCESS_API_URL (y el backend debe permitir ese origen con credenciales).
 */
const BASE_URL =
  (import.meta.env.VITE_BUSINESS_ACCESS_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/business-access";
const TIMEOUT_MS = 15_000;

export type AccessErrorKind =
  | "invalid-code"
  | "session-expired"
  | "reverification-required"
  | "validation"
  | "business-paused"
  | "not-assigned-boss"
  | "forbidden"
  | "not-found"
  | "email-not-assigned"
  | "rate-limited"
  | "network"
  | "timeout"
  | "server";

export class AccessError extends Error {
  constructor(
    readonly kind: AccessErrorKind,
    readonly status: number | null,
    message: string,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "AccessError";
  }
}

/** Transient failure of session/refresh. The deadline is shared by concurrent callers. */
export class SessionRefreshError extends AccessError {
  constructor(error: AccessError, readonly retryAt = 0) {
    super(error.kind, error.status, error.message, error.retryAfterSeconds);
  }
}

function retryAfter(value: string | null): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(Date.now() + seconds * 1000) ? seconds : null;
  }
  const date = value.endsWith(" GMT") ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - Date.now()) / 1000)) : null;
}

/** Un negocio que la persona administra ahora mismo (el servidor solo devuelve los autorizados). */
export interface AdministeredBusiness {
  id: string;
  name: string;
  category: string;
  /** El texto libre de la categoría, solo cuando es "other". */
  categoryOther: string | null;
  modules: string[];
}

/** Un rol de la persona en un negocio: administrador (jefe) u operador de un módulo. */
export type AccessRole = "admin" | "operator";
/**
 * Algo que la persona puede abrir ahora mismo: un negocio en un rol. Un mismo correo puede tener varios (jefe de un negocio,
 * operador de otro, o ambos en el mismo). Lo decide el servidor en cada petición; esto solo lo muestra.
 */
export interface AccessGrant {
  /** `<businessId>:<role>` */
  key: string;
  businessId: string;
  businessName: string;
  category: string;
  categoryOther: string | null;
  role: AccessRole;
  /** Administrador: los módulos habilitados del negocio. Operador: solo el módulo al que está asignado. */
  modules: string[];
  personName: string;
  /** Operador: las vistas de su módulo que puede usar, en orden, y la primera (donde aterriza). Administrador: `null`. */
  views: string[] | null;
  firstView: string | null;
  /** Un operador pendiente (todavía no ha iniciado sesión con código) no puede operar. */
  operable: boolean;
}
/** Lo que recibe el navegador al abrir o renovar una sesión. */
export interface SessionGrant {
  accessToken: string;
  expiresInSeconds: number;
  admin: { email: string; remember: boolean };
  /** Todo lo que puede abrir, en cualquier rol. */
  accesses: AccessGrant[];
  /** Solo los negocios que administra (los mismos accesos con rol `admin`). */
  businesses: AdministeredBusiness[];
}

/** Las reglas del código (vigencia, reenvío e intentos): son las mismas para cualquier correo. */
export interface CodeRules {
  expiresInMinutes: number;
  resendAfterSeconds: number;
  maxAttempts: number;
}

export interface SessionInfo {
  email: string;
  remember: boolean;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
}

interface ErrorBody {
  message?: string | string[];
  code?: string;
}

function kindOf(status: number, path: string, code: string | undefined): AccessErrorKind {
  if (status === 400) return "validation";
  if (status === 401) {
    if (code === "session-expired") return "session-expired";
    return path === "/business-access/otp/verify" ? "invalid-code" : "session-expired";
  }
  if (status === 403 && (code === "business-paused" || code === "not-assigned-boss")) return code;
  if (status === 403) return code === "reverification-required" ? "reverification-required" : "forbidden";
  if (status === 404) return code === "email-not-assigned" ? "email-not-assigned" : "not-found";
  if (status === 429) return "rate-limited";
  return "server";
}

async function request<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: init.method ?? "GET",
      // Envía y recibe la cookie de sesión (HttpOnly: el código de la página nunca la ve).
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    throw new AccessError(aborted ? "timeout" : "network", null, aborted ? "The service took too long to respond" : "Could not reach the service");
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { message, code } = (body as ErrorBody | null) ?? {};
    const text = Array.isArray(message) ? message.join(", ") : (message ?? response.statusText);
    const retry = retryAfter(response.headers.get("Retry-After"));
    throw new AccessError(kindOf(response.status, path, code), response.status, text, retry);
  }
  return body as T;
}

const retryKey = "necto:business-access:refresh-retry-at";
let retryAt = 0;
let pendingRefresh: Promise<SessionGrant> | null = null;

function setRetryAt(deadline: number) {
  retryAt = deadline;
  try {
    if (deadline) sessionStorage.setItem(retryKey, String(deadline));
    else sessionStorage.removeItem(retryKey);
  } catch { /* Keep the in-memory deadline when browser storage is unavailable. */ }
}

async function refreshSession(): Promise<SessionGrant> {
  if (pendingRefresh) return pendingRefresh;
  try {
    retryAt = Number(sessionStorage.getItem(retryKey)) || retryAt;
  } catch { /* The in-memory deadline still applies. */ }
  const remaining = Math.ceil((retryAt - Date.now()) / 1000);
  if (remaining > 0) {
    throw new SessionRefreshError(new AccessError("rate-limited", 429, "Wait before refreshing", remaining), retryAt);
  }
  if (retryAt) setRetryAt(0);
  pendingRefresh = request<SessionGrant>("/business-access/session/refresh", { method: "POST" })
    .catch((error: unknown) => {
      if (!(error instanceof AccessError)) throw error;
      if (error.kind === "rate-limited") {
        const deadline = error.retryAfterSeconds ? Date.now() + error.retryAfterSeconds * 1000 : 0;
        setRetryAt(deadline);
        throw new SessionRefreshError(error, deadline);
      }
      if (error.kind === "network" || error.kind === "timeout") throw new SessionRefreshError(error);
      throw error;
    })
    .finally(() => { pendingRefresh = null; });
  return pendingRefresh;
}

export const businessAccessApi = {
  /** Starts a business-admin session scoped to one owned business from an active SuperAdmin token. */
  startSessionFromOwner(businessId: string, superAdminToken: string): Promise<SessionGrant> {
    return request<SessionGrant>("/business-access/session/from-owner", {
      method: "POST",
      body: { businessId },
      token: superAdminToken,
    });
  },
  /** Pide el código. Si el correo no es jefe de ningún negocio activo, falla con `email-not-assigned`. */
  requestCode(email: string): Promise<CodeRules> {
    return request<CodeRules>("/business-access/otp/request", { method: "POST", body: { email } });
  },
  /** `remember` es la decisión explícita de la persona de recordar este dispositivo (hasta 30 días). */
  verifyCode(email: string, code: string, remember: boolean): Promise<SessionGrant> {
    return request<SessionGrant>("/business-access/otp/verify", { method: "POST", body: { email, code, remember } });
  },
  /** ¿Hay una sesión vigente en este navegador? 401 si no. */
  currentSession(): Promise<SessionInfo> {
    return request<SessionInfo>("/business-access/session");
  },
  /** Continúa con la sesión de este navegador: token nuevo y negocios autorizados en este momento. */
  refresh: refreshSession,
  /** Cierra la sesión en el servidor y borra la cookie. Sirve para cerrar sesión y para olvidar el dispositivo. */
  signOut(): Promise<void> {
    return request<void>("/business-access/session", { method: "DELETE" });
  },
  business(token: string, businessId: string): Promise<AdministeredBusiness> {
    return request<AdministeredBusiness>(`/business-access/businesses/${encodeURIComponent(businessId)}`, { token });
  },
};
