import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Input } from "@/elements/form/input";
import { Select } from "@/elements/form/select";
import { Button } from "@/elements/ui/button";
import { checkPhone, COUNTRIES, onboardingProfileStore, phoneFieldError, serviceErrorMessage, splitPhone } from "@/modules/onboarding";
import { formatPhoneDisplay } from "../profile/profileHelpers";

const countryOptions = COUNTRIES.map(({ dialCode, label }) => ({ value: dialCode, label }));

export function ProfilePhoneField({ phone }: { phone: string | null }) {
  const inputId = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<ReturnType<typeof splitPhone> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const editing = draft !== null;

  useEffect(() => {
    if (editing) document.getElementById(inputId)?.focus();
  }, [editing, inputId]);

  function closeEditor() {
    setDraft(null);
    setError(null);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || saving) return;
    const check = checkPhone(draft.dialCode, draft.number);
    if (!check.e164) {
      setError(check.error);
      document.getElementById(inputId)?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onboardingProfileStore.savePhone(check.e164);
      setSaved(true);
      closeEditor();
    } catch (failure) {
      setError(phoneFieldError(failure) ?? serviceErrorMessage(failure));
      requestAnimationFrame(() => document.getElementById(inputId)?.focus());
    } finally {
      setSaving(false);
    }
  }

  if (!draft) {
    return (
      <>
        <span>{formatPhoneDisplay(phone) ?? "Sin registrar"}</span>
        <button type="button" ref={editButton} className="bs-text-button" onClick={() => {
          setSaved(false);
          setDraft(splitPhone(phone));
        }}>
          {phone ? "Editar teléfono" : "Agregar teléfono"}
        </button>
        {saved && <span role="status" className="ws-account-saved-chip">Teléfono guardado</span>}
      </>
    );
  }

  return (
    <form className="ws-account-field w-full" onSubmit={save} noValidate>
      <label htmlFor={inputId}>Número de teléfono</label>
      <div className="flex flex-wrap gap-2">
        <Select name="dialCode" aria-label="País e indicativo" options={countryOptions} defaultValue={draft.dialCode}
          disabled={saving} onChange={(dialCode) => { setDraft({ ...draft, dialCode }); setError(null); }} />
        <div className="min-w-32 flex-1">
          <Input id={inputId} name="phone" type="tel" autoComplete="tel-national" required maxLength={25}
            value={draft.number} disabled={saving} error={Boolean(error)}
            aria-describedby={error ? `${inputId}-hint ${inputId}-error` : `${inputId}-hint`}
            onChange={(event) => { setDraft({ ...draft, number: event.target.value }); setError(null); }} />
        </div>
      </div>
      <p id={`${inputId}-hint`} className="ws-account-field-hint">Selecciona el país y escribe el número sin el indicativo.</p>
      {error && <p id={`${inputId}-error`} className="bs-error" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" className="ws-primary" disabled={saving} loading={saving}>Guardar teléfono</Button>
        <Button type="button" variant="outline" className="ws-secondary" disabled={saving} onClick={closeEditor}>Cancelar</Button>
      </div>
    </form>
  );
}
