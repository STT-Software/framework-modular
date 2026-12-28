import { AccessError, type AccessErrorKind } from "@/modules/business-access";
import type { ModuleId } from "@/modules/businesses";
import { readPermissions, type MessagingPermissions, type Revocation } from "../integrations/permissions";
import {
  isMenuPreview, isWelcomeMenu, type MenuPreview, type PreviewMessage, type WelcomeMenu,
} from "../integrations/menu";
import {
  isPendingReplies, isWhatsAppCloudTest, isWhatsAppSettings, type PendingReplies, type ReplyModule,
  type WhatsAppAction, type WhatsAppCloudTest, type WhatsAppSettings,
} from "../integrations/whatsapp";
import type { SetupState, SetupStep, WeekSchedule } from "../types";

/**
 * Cliente HTTP de las rutas /business-setup del backend (contrato en el README de packages/services/necto-api).
 * Toda llamada lleva el token del administrador, que pone la sesión de business-access (`withToken` lo renueva una vez
 * si venció). Por defecto llama a "/api/business-setup", que el dev server de Vite redirige quitando ese prefijo; por eso
 * cada ruta empieza por "/business-setup". En otros entornos se define VITE_BUSINESS_SETUP_API_URL.
 */
const BASE_URL = (import.meta.env.VITE_BUSINESS_SETUP_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/business-setup";
const TIMEOUT_MS = 20_000;

/** Un error del servicio. Es un `AccessError` (así la sesión sabe renovarse) y añade los errores por campo. */
export class SetupError extends AccessError {
  constructor(
    kind: AccessErrorKind,
    status: number | null,
    message: string,
    /** Errores por campo del servidor: `{ "schedule.mon.ranges.0.end": ["…"] }`. */
    readonly fields: Record<string, string[]> = {},
    /** Código estable del servidor: `module-not-enabled`, `setup-incomplete`, `invalid-logo`, `invalid-schedule`... */
    readonly code: string | null = null,
  ) {
    super(kind, status, message);
    this.name = "SetupError";
  }
}

interface ErrorBody {
  message?: string | string[];
  code?: string;
  fields?: Record<string, string[]>;
}

function kindOf(status: number, code: string | undefined): AccessErrorKind {
  if (status === 400 || status === 409 || status === 413) return "validation";
  if (status === 401) return "session-expired";
  if (status === 403) return code === "reverification-required" ? "reverification-required" : "forbidden";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  return "server";
}

async function send(path: string, token: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: init.method ?? "GET",
      credentials: "include",
      headers: {
        Authorization: `Bearer ${token}`,
        // Con un FormData el navegador pone su propio Content-Type (con el límite del multipart).
        ...(init.json !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.form ?? (init.json === undefined ? undefined : JSON.stringify(init.json)),
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    throw new SetupError(aborted ? "timeout" : "network", null, aborted ? "The service took too long to respond" : "Could not reach the service");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const body = ((await response.json().catch(() => null)) as ErrorBody | null) ?? {};
    const text = Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? response.statusText);
    throw new SetupError(kindOf(response.status, body.code), response.status, text, body.fields ?? {}, body.code ?? null);
  }
  return response;
}

async function json(path: string, token: string, init?: { method?: string; json?: unknown; form?: FormData }): Promise<SetupState> {
  return (await send(path, token, init)).json() as Promise<SetupState>;
}

const root = (businessId: string) => `/business-setup/businesses/${encodeURIComponent(businessId)}`;
const pendingPath = (businessId: string) => `${root(businessId)}/integrations/whatsapp/pending`;
const menuPath = (businessId: string) => `${root(businessId)}/integrations/whatsapp/menu`;

export const businessSetupApi = {
  get: (token: string, businessId: string) => json(root(businessId), token),
  async whatsAppSettings(token: string, businessId: string, command?: WhatsAppAction & { version: number }): Promise<WhatsAppSettings> {
    const response = await send(`${root(businessId)}/integrations/whatsapp`, token, command && { method: "POST", json: command });
    const data: unknown = await response.json();
    if (!isWhatsAppSettings(data, businessId) || (command && data.version <= command.version)) {
      throw new SetupError("server", null, "Unexpected WhatsApp settings response");
    }
    return data;
  },
  async whatsAppCloudTest(token: string, businessId: string, id?: string): Promise<WhatsAppCloudTest> {
    const path = `${root(businessId)}/integrations/whatsapp/cloud-test`;
    const response = await send(path, token, id === undefined ? undefined : { method: "POST", json: { id } });
    const data: unknown = await response.json();
    if (!isWhatsAppCloudTest(data)) throw new SetupError("server", null, "Unexpected WhatsApp cloud test response");
    return data;
  },
  async pendingReplies(token: string, businessId: string): Promise<PendingReplies> {
    const data: unknown = await (await send(pendingPath(businessId), token)).json();
    if (!isPendingReplies(data)) throw new SetupError("server", null, "Unexpected pending WhatsApp replies");
    return { ...data, items: data.items.slice(0, 20) };
  },
  async assignReply(token: string, businessId: string, id: string, module: ReplyModule): Promise<void> {
    const path = `${pendingPath(businessId)}/${encodeURIComponent(id)}/assign`;
    const response = await send(path, token, { method: "POST", json: { module } });
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("assigned" in data) || data.assigned !== true) {
      throw new SetupError("server", null, "Unexpected WhatsApp assignment response");
    }
  },
  async closeConversation(token: string, businessId: string, id: string): Promise<void> {
    const path = `${pendingPath(businessId)}/${encodeURIComponent(id)}/close`;
    const response = await send(path, token, { method: "POST", json: {} });
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("closed" in data) || data.closed !== true) {
      throw new SetupError("server", null, "Unexpected WhatsApp conversation closure response");
    }
  },
  async welcomeMenu(token: string, businessId: string, enabled?: boolean): Promise<WelcomeMenu> {
    const init = enabled === undefined ? undefined : { method: "PUT", json: { enabled } };
    const data: unknown = await (await send(menuPath(businessId), token, init)).json();
    if (!isWelcomeMenu(data) || (enabled !== undefined && data.enabled !== enabled)) {
      throw new SetupError("server", null, "Unexpected WhatsApp menu response");
    }
    return data;
  },
  async previewMenu(token: string, businessId: string, messages: PreviewMessage[]): Promise<MenuPreview> {
    const response = await send(`${menuPath(businessId)}/preview`, token, { method: "POST", json: { messages } });
    const data: unknown = await response.json();
    if (!isMenuPreview(data)) throw new SetupError("server", null, "Unexpected WhatsApp menu preview");
    return data;
  },
  async messagingPermissions(token: string, businessId: string, phone: string, purpose?: Revocation): Promise<MessagingPermissions> {
    const action = purpose === undefined ? "lookup" : "revoke";
    const path = `${root(businessId)}/integrations/whatsapp/permissions/${action}`;
    const response = await send(path, token, { method: "POST", json: purpose === undefined ? { phone } : { phone, purpose } });
    const result = readPermissions(await response.json(), phone);
    if (!result || (purpose === "all" && !result.blocked) ||
      (purpose && purpose !== "all" && !result.permissions.some((row) => row.purpose === purpose && row.status === "revoked"))) {
      throw new SetupError("server", null, "Unexpected WhatsApp permissions response");
    }
    return result;
  },
  saveProfile: (token: string, businessId: string, body: Record<string, string | null>) =>
    json(`${root(businessId)}/profile`, token, { method: "PUT", json: body }),
  saveCategory: (token: string, businessId: string, category: string, categoryOther: string | null, turnosProfile: string | null) =>
    json(`${root(businessId)}/category`, token, {
      method: "PUT",
      json: { category, ...(categoryOther === null ? {} : { categoryOther }), ...(turnosProfile === null ? {} : { turnosProfile }) },
    }),
  saveSchedule: (token: string, businessId: string, schedule: WeekSchedule) =>
    json(`${root(businessId)}/schedule`, token, { method: "PUT", json: { schedule } }),
  saveModuleSchedule: (token: string, businessId: string, moduleId: ModuleId, body: { inherit: boolean; schedule?: WeekSchedule }) =>
    json(`${root(businessId)}/schedule/modules/${encodeURIComponent(moduleId)}`, token, { method: "PUT", json: body }),
  saveProgress: (token: string, businessId: string, step: SetupStep) =>
    json(`${root(businessId)}/progress`, token, { method: "PUT", json: { step } }),
  complete: (token: string, businessId: string) => json(`${root(businessId)}/complete`, token, { method: "POST" }),
  uploadLogo: (token: string, businessId: string, file: File) => {
    const form = new FormData();
    form.append("logo", file);
    return json(`${root(businessId)}/logo`, token, { method: "PUT", form });
  },
  removeLogo: (token: string, businessId: string) => json(`${root(businessId)}/logo`, token, { method: "DELETE" }),
  /** La imagen necesita el token, así que se descarga con fetch y la página la muestra con un `blob:` URL. */
  async downloadLogo(token: string, businessId: string): Promise<Blob> {
    return (await send(`${root(businessId)}/logo`, token)).blob();
  },
};
