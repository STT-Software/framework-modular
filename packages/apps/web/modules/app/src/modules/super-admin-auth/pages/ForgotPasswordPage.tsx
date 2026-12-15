import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Alert } from "@/elements/ui/alert";
import { formatClock, useTick } from "@/hooks/useTick";
import { PageMeta } from "@/shell/meta";
import { PasswordField, TextField } from "../components/AuthFields";
import { FormHeading } from "../components/FormHeading";
import { SubmitButton } from "../components/SubmitButton";
import { PasswordResetStore } from "../stores/passwordReset.store";

const linkStyle = "text-[14px] font-bold text-[#190088] hover:underline dark:text-[#97D6DF]";

const ConfirmationFields = observer(({ store, now }: { store: PasswordResetStore; now: number }) => {
  const [focused, setFocused] = useState(false);
  const wait = store.resendAt - now;
  const codeError = store.attempted && store.codeError;
  return (
    <>
      <div>
        <label htmlFor="reset-code" className="mb-2 block text-[14px] font-bold">Código de verificación</label>
        <div className="sa-otp">
          <div className="sa-otp-cells" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className={focused && i === Math.min(store.code.length, 5) ? "is-current" : undefined}>
                {store.code[i] ?? ""}
              </span>
            ))}
          </div>
          <input
            id="reset-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            required
            value={store.code}
            onChange={(event) => store.setCode(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-invalid={Boolean(codeError)}
            aria-describedby="reset-code-hint"
          />
        </div>
        <p id="reset-code-hint" className="mt-2 text-[14px]" aria-live="polite">
          {codeError || `El código es válido durante ${store.expiresInSeconds / 60} minutos.`}
        </p>
        <div className="sa-resend">
          <button type="button" onClick={store.send} disabled={wait > 0}>
            {store.busy === "send" ? "Enviando…" : wait > 0 ? `Reenviar en ${formatClock(wait)}` : "Reenviar código"}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={store.changeEmail}>Cambiar correo</button>
        </div>
      </div>
      <div>
        <PasswordField
          id="reset-password"
          name="newPassword"
          label="Nueva contraseña"
          placeholder="Ingresa tu nueva contraseña"
          value={store.password}
          onChange={store.setPassword}
          autoComplete="new-password"
          error={store.attempted ? store.passwordError : null}
          required
        />
        <p className="mt-2 text-[14px]" role="status">
          {!store.passwordError ? "✓ La contraseña cumple el requisito." : !store.attempted && "Usa entre 8 y 72 caracteres."}
        </p>
      </div>
      <PasswordField
        id="reset-confirmation"
        name="confirmation"
        label="Confirmar nueva contraseña"
        placeholder="Repite tu nueva contraseña"
        value={store.confirmation}
        onChange={store.setConfirmation}
        error={store.attempted ? store.confirmationError : null}
        autoComplete="new-password"
        required
      />
    </>
  );
});

const ForgotPasswordPage = observer(() => {
  const [store] = useState(() => new PasswordResetStore());
  const { step, busy } = store;
  const now = useTick(1000, step === "confirm" || store.retryAt > 0);
  const retry = store.retryAt - now;
  const requesting = step === "request";
  const success = step === "success";
  const title = success ? "Tu contraseña se actualizó correctamente" : requesting ? "Recupera tu contraseña" : "Crea una nueva contraseña";

  useEffect(() => {
    if (step === "confirm") document.getElementById("reset-code")?.focus();
    if (step === "success") document.getElementById("reset-success")?.focus();
  }, [step]);

  return (
    <section className="sa-fade-in text-[#212121] dark:text-[#ECECEC]" aria-labelledby="reset-title">
      <PageMeta title="Necto · Recuperar contraseña" />
      <FormHeading
        id="reset-title"
        eyebrow={success ? "CUENTA DE DUEÑO" : requesting ? "PASO 1 DE 2" : "PASO 2 DE 2"}
        title={title}
        subtitle={success
          ? "Ya puedes iniciar sesión con tu nueva contraseña."
          : requesting
            ? "Ingresa el correo de tu cuenta de dueño para recibir un código de verificación."
            : "Si existe una cuenta asociada a ese correo, te enviamos un código de 6 dígitos."}
      />
      {success ? (
        <Link id="reset-success" to="/super/login" className="flex min-h-12 items-center justify-center rounded-[9px] bg-[#FF3F1A] text-[14px] font-bold text-[#212121] hover:bg-[#ff5c3a]">
          Iniciar sesión
        </Link>
      ) : (
        <>
          <form noValidate aria-busy={Boolean(busy)} onSubmit={(event) => {
            event.preventDefault();
            if (requesting) void store.send();
            else void store.confirm();
          }}>
            <fieldset className="min-w-0 space-y-5" disabled={Boolean(busy) || retry > 0}>
              {requesting ? (
                <TextField
                  id="reset-email"
                  type="email"
                  name="email"
                  label="Correo electrónico"
                  placeholder="Ingresa tu correo"
                  value={store.email}
                  onChange={store.setEmail}
                  error={store.attempted ? store.emailError : null}
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              ) : <ConfirmationFields store={store} now={now} />}
              <SubmitButton loading={requesting ? busy === "send" : busy === "confirm"}>
                {requesting ? "Enviar código" : "Actualizar contraseña"}
              </SubmitButton>
            </fieldset>
            {store.error && (
              <div className="mt-4" role="alert">
                <Alert variant="error" title="No pudimos continuar" message={store.error} />
              </div>
            )}
            {retry > 0 && <p className="mt-4 text-[14px]">Demasiados intentos. Vuelve a intentarlo en {formatClock(retry)}.</p>}
          </form>
          <div className="mt-6 text-center">
            <Link className={linkStyle} to="/super/login">Volver al inicio de sesión</Link>
          </div>
        </>
      )}
    </section>
  );
});

export default ForgotPasswordPage;
