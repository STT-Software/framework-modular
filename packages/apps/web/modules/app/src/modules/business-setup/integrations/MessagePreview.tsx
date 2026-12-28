import { initialsOf } from "../initials";
import type { EventId, WhatsAppEvent } from "./whatsapp";

export const eventLabels: Record<EventId, string> = {
  "turn-created": "Turno creado",
  "turn-called": "Turno llamado",
  "order-confirmed": "Pedido confirmado",
  "order-ready": "Pedido listo para recoger",
};

export function previewText(event: WhatsAppEvent, businessName: string) {
  const code = event.id.startsWith("turn-") ? "T-024" : "P-1042";
  return event.text.trim().replace(/{{(negocio|codigo)}}/g, (_, key) => key === "negocio" ? businessName : code);
}

export function MessagePreview({ event, businessName }: { event: WhatsAppEvent; businessName: string }) {
  return (
    <div className="wa-chat">
      <div className="wa-chat-heading">
        <span aria-hidden="true">{initialsOf(businessName)}</span>
        <strong>{businessName}</strong>
      </div>
      <div className="wa-chat-body">
        <p>{previewText(event, businessName) || "Escribe el texto de la plantilla para ver el mensaje."}</p>
      </div>
    </div>
  );
}
