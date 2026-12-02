/**
 * Single source of truth for Necto's official customer support channels and URLs.
 * Shared across Help Center, Workspace support dropdown/widget, and NectoFooter.
 */
export const SUPPORT_WHATSAPP_URL =
  "https://api.whatsapp.com/send?phone=573145793333&text=Hola!%20Necesito%20ayuda%20con%20Necto";

export const SUPPORT_EMAIL = "soporte@necto.co";
export const SUPPORT_EMAIL_HREF = `mailto:${SUPPORT_EMAIL}`;

export const SUPPORT_HOURS_LABEL = "Lunes a viernes · 8:00 a. m. – 6:00 p. m. (COT)";
export const SUPPORT_WHATSAPP_SLA = "Respuesta habitual en pocos minutos";
export const SUPPORT_EMAIL_SLA = "Respuesta por correo en hasta 2 días hábiles";

/**
 * Resolves an internal app path (with optional hash) respecting Vite's BASE_URL
 * so `window.open` works reliably even when the app is mounted under a subpath.
 */
export function resolveAppUrl(path: string): string {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
