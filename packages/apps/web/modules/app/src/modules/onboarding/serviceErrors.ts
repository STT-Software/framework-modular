import { OnboardingError } from "./api/onboardingApi";
import { PHONE_FORMAT_ERROR } from "./phone";

/** Texto del campo cuando otra cuenta ya usa el número. */
export const PHONE_IN_USE_MESSAGE = "Este número ya está registrado con otra cuenta. Usa otro número.";

/** Older services also report number conflicts without a code. */
export function isPhoneInUseError(error: unknown): boolean {
  return error instanceof OnboardingError && (error.code === "phone-in-use" || (error.kind === "conflict" && error.code === null));
}

export function phoneFieldError(error: unknown): string | null {
  if (isPhoneInUseError(error)) return PHONE_IN_USE_MESSAGE;
  if (error instanceof OnboardingError && error.kind === "validation") return PHONE_FORMAT_ERROR;
  return null;
}

/** Texto que ve la persona según el error del servicio (los textos del servidor van en inglés). */
export function serviceErrorMessage(error: unknown): string {
  if (error instanceof OnboardingError) {
    if (error.code === "phone-in-use") return PHONE_IN_USE_MESSAGE;
    switch (error.kind) {
      case "rate-limited":
        return "Demasiados intentos. Espera un minuto e inténtalo de nuevo.";
      case "network":
      case "timeout":
        return "No pudimos conectar con el servicio. Revisa tu conexión e inténtalo de nuevo.";
      case "unauthorized":
        return "Tu sesión venció. Inicia sesión de nuevo.";
      case "validation":
        return "Revisa los datos ingresados.";
      default:
        return "Ocurrió un problema en el servicio. Inténtalo de nuevo en unos minutos.";
    }
  }
  return "Ocurrió un error inesperado.";
}
