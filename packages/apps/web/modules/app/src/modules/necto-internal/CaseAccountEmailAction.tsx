import { useRef, useState, type FormEvent } from "react";
import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { formatClock, useTick } from "@/hooks/useTick";
import { verificationState } from "./accountEmail";
import type { AccountEmailConfirmation, AccountEmailRequest, SupportCase } from "./internalApi";

export default function CaseAccountEmailAction({ currentEmail, item, busy, onRequest, onConfirm }: {
  currentEmail: string;
  item: SupportCase;
  busy: boolean;
  onRequest: (body: AccountEmailRequest) => Promise<void>;
  onConfirm: (body: AccountEmailConfirmation) => Promise<void>;
}) {
  const pending = item.pendingEmail;
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState(pending?.newEmail ?? "");
  const [reason, setReason] = useState(pending?.reason ?? "");
  const [code, setCode] = useState("");
  const submitting = useRef(false);
  const now = useTick(1000, !!pending);
  const state = pending && verificationState(pending, now);
  const wait = state?.resendIn ?? 0;
  const disabled = busy || !!item.pendingAction;
  const verifying = !!pending && !editing;
  const stale = pending && pending.previousEmail !== currentEmail;
  const canConfirm = state?.canConfirm && !stale && /^\d{6}$/.test(code);

  async function run(action: () => Promise<void>) {
    if (disabled || submitting.current) return;
    submitting.current = true;
    try {
      await action();
    } finally {
      submitting.current = false;
    }
  }

  function request(newEmail: string, reason: string) {
    if (wait || !newEmail.trim() || !reason.trim()) return;
    void run(() => onRequest({ newEmail: newEmail.trim(), reason: reason.trim(), operationId: crypto.randomUUID() }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending && verifying) {
      if (canConfirm) void run(() => onConfirm({ code, operationId: pending.operationId }));
    } else {
      request(email, reason);
    }
  }

  return <section className="ni-business-actions ni-account-email" aria-labelledby="ni-account-title">
    <header>
      <span className="ni-row-icon ni-tone-purple"><EnvelopeIcon aria-hidden="true" /></span>
      <div>
        <h3 id="ni-account-title">Cambiar correo de cuenta SuperAdmin</h3>
        <p>Correo actual de acceso</p><strong>{currentEmail}</strong>
      </div>
    </header>
    <form className="ni-support-form" onSubmit={submit}>
      {pending && verifying && state ? <>
        <div>
          <p>Correo de destino</p><strong>{pending.newEmail}</strong>
          <p className="ni-business-hint">Motivo · {pending.reason}</p>
        </div>
        <div>
          <Label htmlFor="ni-account-code">Código de 6 dígitos</Label>
          <Input id="ni-account-code" type="tel" autoComplete="one-time-code" required maxLength={12}
            aria-describedby="ni-code-state" disabled={disabled || !state.canConfirm || !!stale}
            value={code} onChange={event => setCode(event.target.value.replace(/\s/g, ""))} />
          <p className="ni-business-hint" id="ni-code-state">
            {stale ? "La cuenta cambió. Solicita otro código." : !pending.attemptsLeft ? "Se agotaron los intentos. Solicita otro código."
              : !state.expiresIn ? "El código venció. Solicita otro."
              : `Vence en ${formatClock(state.expiresIn)} · Intentos disponibles ${pending.attemptsLeft}`}
          </p>
        </div>
        <Button size="sm" className="ni-primary" type="submit" disabled={disabled || !canConfirm}>Confirmar y aplicar cambio</Button>
        <div className="ni-case-actions">
          <Button size="sm" variant="outline" type="button" disabled={disabled || wait > 0}
            onClick={() => request(pending.newEmail, pending.reason)}>{wait ? `Reenviar en ${formatClock(wait)}` : "Reenviar código"}</Button>
          <Button size="sm" variant="ghost" type="button" disabled={disabled} onClick={() => setEditing(true)}>Editar solicitud</Button>
        </div>
      </> : <>
        <p className="ni-business-hint">También se actualizará el acceso a los negocios que el titular administra con este correo. Los contactos y los administradores delegados se conservan.</p>
        <div>
          <Label htmlFor="ni-account-email">Nuevo correo</Label>
          <Input id="ni-account-email" type="email" autoComplete="off" required maxLength={254} disabled={disabled}
            value={email} onChange={event => setEmail(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="ni-account-reason">Motivo</Label>
          <textarea id="ni-account-reason" value={reason} required disabled={disabled} maxLength={400}
            onChange={event => setReason(event.target.value)} />
        </div>
        <Button size="sm" className="ni-primary" type="submit" disabled={disabled || !!wait || !email.trim() || !reason.trim()}>
          {wait ? `Enviar en ${formatClock(wait)}` : "Enviar código de verificación"}
        </Button>
        {pending && <Button size="sm" variant="ghost" type="button" disabled={disabled} onClick={() => setEditing(false)}>Volver al código</Button>}
      </>}
    </form>
  </section>;
}
