import { InternalApiError, type PendingEmail } from "./internalApi";

export function verificationState(pending: PendingEmail, now: number) {
  const expiresIn = Math.max(0, Date.parse(pending.expiresAt) - now);
  const resendIn = Math.max(0, Date.parse(pending.resendAt) - now);
  return { expiresIn, resendIn, canConfirm: expiresIn > 0 && pending.attemptsLeft > 0 };
}

export function accountEmailProblem(error: unknown) {
  if (error instanceof InternalApiError) {
    switch (error.code) {
      case "email-code-invalid": return "Código incorrecto. Revisa los seis dígitos.";
      case "email-code-locked": return "Se agotaron los intentos. Solicita otro código.";
      case "email-code-expired": return "El código venció. Solicita otro.";
      case "email-request-replaced": return "La solicitud cambió. Usa el código más reciente.";
      case "email-delivery-failed": return "No se pudo enviar el correo. Revisa la dirección y vuelve a enviarlo cuando termine la espera.";
      case "account-email-same": return "El nuevo correo debe ser diferente del actual.";
      case "account-email-taken": return "Este correo ya está en uso o tiene un registro pendiente.";
      case "account-email-changed": return "El correo de la cuenta cambió. Revisa el correo actual y solicita otro código.";
      case "support-case-resolved": return "El caso ya fue resuelto.";
      case "support-action-pending": return "Completa el cambio de negocio pendiente antes de continuar.";
    }
    if (error.status === 429) return "Espera antes de volver a intentarlo.";
    if (error.status === 400) return "Revisa los datos ingresados.";
    if (error.status === 404) return "El caso o la cuenta ya no está disponible.";
    if (error.status === 409) return "Revisa el estado del caso y el correo actual antes de continuar.";
  }
  return "No se pudo comprobar el resultado. Revisa la solicitud y el historial del caso.";
}
