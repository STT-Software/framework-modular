import { useId, useRef, useState } from "react";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { eventLabels, MessagePreview } from "./MessagePreview";
import { validateTemplateText, type WhatsAppAction, type WhatsAppEvent } from "./whatsapp";

const confirmations = {
  connect: {
    title: "Conectar línea de prueba",
    description: "Necto usará el número ficticio +1 202 555 0147 para simular la conexión. No necesitas iniciar sesión en Meta ni registrar un teléfono.",
    submit: "Conectar línea de prueba",
  },
  reconnect: {
    title: "Reconectar la línea de prueba",
    description: "Volverás a usar la línea ficticia +1 202 555 0147 con las plantillas y los avisos guardados para este negocio.",
    submit: "Reconectar",
  },
  disconnect: {
    title: "Desconectar la línea de prueba",
    description: "Los avisos quedarán en pausa hasta que reconectes la línea. Se conservarán tus plantillas, preferencias e historial.",
    submit: "Desconectar",
  },
};

export type DialogState = { action: keyof typeof confirmations } | { action: "edit"; event: WhatsAppEvent };

interface Props {
  dialog: DialogState;
  businessName: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (action: WhatsAppAction) => void;
}

export function WhatsAppDialog({ dialog, businessName, saving, error, onClose, onSubmit }: Props) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const event = dialog.action === "edit" ? dialog.event : null;
  const [text, setText] = useState(event?.text ?? "");
  const validation = event ? validateTemplateText(text) : null;
  const copy = dialog.action === "edit" ? {
    title: eventLabels[dialog.event.id],
    description: `${dialog.event.templateName} · Borrador local en español`,
    submit: "Guardar plantilla",
  } : confirmations[dialog.action];

  function insertVariable(value: string) {
    const input = field.current;
    if (!input) return;
    const start = input.selectionStart;
    const next = text.slice(0, start) + value + text.slice(input.selectionEnd);
    if (next.length > 500) return;
    setText(next);
    input.focus();
    requestAnimationFrame(() => input.setSelectionRange(start + value.length, start + value.length));
  }

  return (
    <ConfigModal className="wa-dialog" open labelledBy={id} onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (validation || saving) return;
        if (dialog.action === "edit") {
          onSubmit({ action: "save-event", eventId: dialog.event.id, text, enabled: dialog.event.enabled });
        } else onSubmit(dialog);
      }}>
        <div>
          <h2 id={id}>{copy.title}</h2>
          <p>{copy.description}</p>
        </div>
        {event && (
          <>
            <div>
              <div className="wa-row">
                <Label htmlFor={`${id}-text`}>Texto del mensaje</Label>
                <small>{text.length}/500</small>
              </div>
              <textarea
                id={`${id}-text`} ref={field} value={text} maxLength={500} rows={3}
                aria-invalid={!!validation} aria-describedby={`${id}-hint`} disabled={saving}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="wa-actions wa-variables">
                Insertar
                {["{{negocio}}", "{{codigo}}"].map((value) => (
                  <button type="button" key={value} disabled={saving} onClick={() => insertVariable(value)}>{value}</button>
                ))}
              </div>
              <p id={`${id}-hint`} className={validation ? "wa-error" : undefined}>
                {validation ?? "Usa datos de ejemplo. Esta plantilla se guarda en Necto y no se envía a Meta."}
              </p>
            </div>
            <MessagePreview businessName={businessName} event={{ ...event, text }} />
          </>
        )}
        {error && <p role="alert" className="wa-error">{error}</p>}
        <div className="wa-actions">
          <Button variant="outline" className="bs-btn-secondary" type="button" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button type="submit" className="wa-primary" disabled={!!validation} loading={saving}>{copy.submit}</Button>
        </div>
      </form>
    </ConfigModal>
  );
}
