import type { ReplyModule } from "./whatsapp";

export type Revocation = ReplyModule | "all";
export const permissionStatuses = { granted: "Concedido", revoked: "Revocado", unknown: "Sin autorización registrada" };
export const permissionSources = {
  "turnos-form": "Formulario de Turnos",
  "pedidos-form": "Formulario de Pedidos",
  admin: "Administración",
  whatsapp: "WhatsApp",
};

export interface MessagingPermissions {
  senderLabel: string;
  blocked: boolean;
  blockedAt: string | null;
  windowEndsAt: string | null;
  permissions: {
    purpose: ReplyModule;
    status: keyof typeof permissionStatuses;
    at: string | null;
    source: keyof typeof permissionSources | null;
  }[];
}

function validDate(value: unknown): boolean {
  return value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
}

/** Keep unexpected response fields and unmasked phone numbers out of the view. */
export function readPermissions(value: unknown, phone: string): MessagingPermissions | null {
  const data = value as MessagingPermissions | null;
  if (!data || typeof data.senderLabel !== "string" || !data.senderLabel.trim() ||
    typeof data.blocked !== "boolean" || !validDate(data.blockedAt) || !validDate(data.windowEndsAt) ||
    !Array.isArray(data.permissions) || !data.permissions.every((row) =>
      (row?.purpose === "turnos" || row?.purpose === "pedidos") && validDate(row.at) &&
      typeof row.status === "string" && Object.hasOwn(permissionStatuses, row.status) &&
      (row.source === null || (typeof row.source === "string" && Object.hasOwn(permissionSources, row.source)))) ||
    new Set(data.permissions.map((row) => row.purpose)).size !== data.permissions.length) return null;

  return {
    senderLabel: data.senderLabel.replace(/\D/g, "").length > 4 ? `••• ${phone.slice(-4)}` : data.senderLabel,
    blocked: data.blocked,
    blockedAt: data.blockedAt,
    windowEndsAt: data.blocked ? null : data.windowEndsAt,
    permissions: data.permissions.map(({ purpose, status, at, source }) => ({ purpose, status, at, source })),
  };
}

export function canRevoke(data: MessagingPermissions | null, purpose: Revocation): boolean {
  return !!data && !data.blocked && (purpose === "all" ||
    data.permissions.some((row) => row.purpose === purpose && row.status === "granted"));
}
