import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Alert } from "@/elements/ui/alert";
import { superAdminAuthApi, SuperAdminAuthError } from "../api/superAdminAuthApi";
import { superAdminSessionStore } from "../stores/superAdminSession.store";
import { validateIdentifier, validateLoginPassword } from "../validation";
import { PasswordField, TextField } from "./AuthFields";
import { SubmitButton } from "./SubmitButton";

/** User-facing copy for login failures. */
function loginErrorMessage(error: unknown): string {
  if (error instanceof SuperAdminAuthError) {
    switch (error.kind) {
      case "unauthorized":
        return "Usuario o contraseña incorrectos.";
      case "rate-limited":
        return "Demasiados intentos. Espera un minuto e inténtalo de nuevo.";
      case "network":
      case "timeout":
        return "No pudimos conectar con el servicio. Revisa tu conexión e inténtalo de nuevo.";
      case "validation":
        return "Revisa los datos ingresados.";
      default:
        return "Ocurrió un problema en el servicio. Inténtalo de nuevo en unos minutos.";
    }
  }
  return "Ocurrió un error inesperado.";
}

export default function SuperAdminLoginForm({ onSuccess }: { onSuccess?: () => void }) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ identifier?: string | null; password?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const nextErrors = {
      identifier: validateIdentifier(identifier),
      password: validateLoginPassword(password),
    };
    setErrors(nextErrors);
    if (nextErrors.identifier || nextErrors.password) return;

    setLoading(true);
    try {
      const result = await superAdminAuthApi.login({ identifier: identifier.trim(), password });
      superAdminSessionStore.signIn(result);
      onSuccess?.();
    } catch (error) {
      setFormError(loginErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          id="login-identifier"
          name="identifier"
          label="Usuario o correo"
          placeholder="Ingresa tu usuario o correo"
          value={identifier}
          onChange={setIdentifier}
          error={errors.identifier}
          autoComplete="username"
          maxLength={254}
          required
        />
        <PasswordField
          id="login-password"
          name="password"
          label="Contraseña"
          placeholder="Ingresa tu contraseña"
          value={password}
          onChange={setPassword}
          error={errors.password}
          autoComplete="current-password"
          required
        />
        <div className="text-right text-[14px] font-bold text-[#190088] dark:text-[#97D6DF]">
          <Link className="hover:underline" to="/super/forgot-password">¿Olvidaste tu contraseña?</Link>
        </div>
        <SubmitButton loading={loading}>Iniciar sesión</SubmitButton>
      </form>

      {formError && (
        <div className="mt-5" aria-live="polite">
          <Alert variant="error" title="No pudimos iniciar sesión" message={formError} />
        </div>
      )}
    </>
  );
}
