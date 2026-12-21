import { makeAutoObservable, runInAction } from "mobx";
import { superAdminAuthApi, SuperAdminAuthError } from "../api/superAdminAuthApi";
import { validateEmail, validateNewPassword, validatePasswordConfirmation } from "../validation";

export const normalizeCode = (value: string) => value.replace(/\s/g, "");

export class PasswordResetStore {
  step: "request" | "confirm" | "success" | "uncertain" = "request";
  email = "";
  code = "";
  password = "";
  confirmation = "";
  busy: "send" | "confirm" | null = null;
  private sentTo = "";
  private cooldownUntil = 0;
  retryAt = 0;
  expiresInSeconds = 0;
  error = "";
  attempted = false;

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get resendAt() {
    return this.email.trim().toLowerCase() === this.sentTo ? this.cooldownUntil : 0;
  }

  get emailError() {
    return validateEmail(this.email);
  }

  get passwordError() {
    return validateNewPassword(this.password);
  }

  get confirmationError() {
    return validatePasswordConfirmation(this.password, this.confirmation);
  }

  get codeError() {
    return /^\d{6}$/.test(this.code) ? null : "Ingresa el código de 6 dígitos.";
  }

  setCode(value: string) {
    const normalized = normalizeCode(value);
    if (/^\d{0,6}$/.test(normalized)) this.code = normalized;
    this.error = "";
  }

  setEmail(value: string) { this.email = value; }
  setPassword(value: string) { this.password = value; }
  setConfirmation(value: string) { this.confirmation = value; }

  private clearSecrets() {
    this.code = "";
    this.password = "";
    this.confirmation = "";
    this.attempted = false;
    this.error = "";
  }

  changeEmail() {
    if (this.busy || this.step !== "confirm") return;
    this.clearSecrets();
    this.step = "request";
  }

  requestAnotherCode() {
    if (this.busy || this.step !== "uncertain") return;
    this.step = "request";
  }

  async send() {
    if (this.busy || (this.step !== "request" && this.step !== "confirm")) return;
    if (Date.now() < Math.max(this.retryAt, this.resendAt)) return;
    this.error = "";
    if (this.emailError) {
      this.attempted = true;
      return;
    }
    this.busy = "send";
    const email = this.email.trim().toLowerCase();
    try {
      const result = await superAdminAuthApi.requestPasswordReset({ email });
      runInAction(() => {
        this.email = email;
        this.sentTo = email;
        this.cooldownUntil = Date.now() + result.resendCooldownSeconds * 1000;
        this.expiresInSeconds = result.expiresInSeconds;
        this.attempted = false;
        this.code = "";
        this.step = "confirm";
      });
    } catch (error) {
      this.fail(error);
    } finally {
      runInAction(() => { this.busy = null; });
    }
  }

  async confirm() {
    if (this.busy || this.step !== "confirm" || Date.now() < this.retryAt) return;
    this.attempted = true;
    this.error = "";
    if (this.codeError || this.passwordError || this.confirmationError) return;
    this.busy = "confirm";
    try {
      await superAdminAuthApi.confirmPasswordReset({ email: this.email, code: this.code, newPassword: this.password });
      runInAction(() => {
        this.clearSecrets();
        this.email = "";
        this.sentTo = "";
        this.step = "success";
      });
    } catch (error) {
      this.fail(error);
    } finally {
      runInAction(() => { this.busy = null; });
    }
  }

  private fail(error: unknown) {
    // Only confirmation can consume a code. A failed send is still safe to retry.
    if (this.busy === "confirm" && (!(error instanceof SuperAdminAuthError) ||
        error.kind === "network" || error.kind === "timeout" || error.kind === "server")) {
      this.clearSecrets();
      this.step = "uncertain";
      return;
    }
    if (error instanceof SuperAdminAuthError) {
      if (error.kind === "rate-limited") {
        this.retryAt = Date.now() + (error.retryAfterSeconds ?? 60) * 1000;
        return;
      }
      if (error.kind === "invalid-code") {
        this.error = "El código no es válido o venció. Revísalo o solicita otro.";
        return;
      }
      if (error.kind === "validation") {
        this.error = this.step === "request" ? "Revisa el correo ingresado." : "Revisa el código y la nueva contraseña.";
        return;
      }
      if (error.kind === "network" || error.kind === "timeout") {
        this.error = "No pudimos conectarnos. Revisa tu conexión y vuelve a intentarlo.";
        return;
      }
    }
    this.error = "No pudimos completar la solicitud. Inténtalo de nuevo más tarde.";
  }
}
