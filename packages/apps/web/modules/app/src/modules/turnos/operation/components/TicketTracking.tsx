import { useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { ArrowPathIcon, ArrowTopRightOnSquareIcon, ChatBubbleLeftEllipsisIcon, LinkIcon } from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import { Badge } from "@/modules/business-dashboard/public";
import { operationApi } from "../api/operationApi";
import { useRemote } from "../hooks/useRemote";
import { operationErrorMessage } from "../messages";
import { operationStore } from "../stores/operation.store";
import type { Ticket, TrackingNotice } from "../types";
import "./ticket-tracking.css";

const labels = {
  created: "Turno creado", approaching: "Quedan dos", next: "Siguiente turno",
  called: "Llamado", recalled: "Nuevo llamado", update: "Actualización manual",
};

const deliveryStates = {
  queued: ["En cola", "blue"],
  sending: ["Enviando", "blue"],
  uncertain: ["Envío sin confirmar", "amber"],
  accepted: ["Aceptado por Meta", "blue"],
  sent: ["Enviado", "blue"],
  delivered: ["Entregado", "green"],
  read: ["Leído", "green"],
  failed: ["Falló el envío", "red"],
  rejected: ["Sin enviar", "amber"],
} as const;

const stopReasons = {
  "template-required": "La plantilla de utilidad aprobada para este aviso ya no está disponible.",
  "service-window-closed": "Pasaron 24 horas desde el último mensaje del cliente.",
  "opted-out": "El cliente retiró su autorización.",
  "consent-required": "Falta una autorización vigente para Turnos.",
  "stale-event": "El aviso ya no corresponde al estado actual del turno o cambió su autorización.",
  "channel-unavailable": "El canal de WhatsApp no está disponible para este destinatario.",
  "line-mismatch": "La línea del negocio ya no coincide con la del aviso.",
  "module-disabled": "Turnos está deshabilitado para este negocio.",
};

function deliveryInfo({ status, reason, nextAttemptAt }: TrackingNotice) {
  const state = deliveryStates[status];
  if (status === "queued" && nextAttemptAt && Number.isFinite(Date.parse(nextAttemptAt))) {
    return { state: ["Reintento programado", "blue"] as const, retry: new Date(nextAttemptAt) };
  }
  if (status === "uncertain") return { state, note: "No se pudo confirmar el envío. Necto no lo repetirá automáticamente." };
  if (status !== "rejected" && status !== "failed") return { state };
  const explanation = reason && Object.hasOwn(stopReasons, reason) ? stopReasons[reason as keyof typeof stopReasons] : null;
  if (status === "failed" && explanation) {
    return { state: ["Envío detenido", "amber"] as const, note: "Necto detuvo el envío al comprobar su vigencia. " + explanation };
  }
  if (reason === "template-required") {
    return { state, note: "Sin una conversación activa de Turnos, este aviso necesita una plantilla aprobada de categoría Utilidad." };
  }
  if (reason === "invalid-recipient") return { state, note: "Revisa el teléfono del cliente." };
  return { state, note: explanation ?? "Consulta con el administrador del negocio." };
}

function NoticeList({ notices }: { notices: TrackingNotice[] }) {
  return (
    <ol className="nt-track-deliveries" aria-label="Avisos de WhatsApp">
      {notices.map((notice) => {
        const { state: [label, color], note, retry } = deliveryInfo(notice);
        const attempts = notice.attempts ?? 0;
        return (
          <li key={notice.kind + notice.at}>
            <div><strong>{labels[notice.kind]}</strong><Badge color={color}>{label}</Badge></div>
            <span className="nt-track-note">
              {notice.mode === "service" && "Respuesta de servicio · "}
              {notice.mode === "template" && "Plantilla de utilidad · "}
              <time dateTime={notice.at}>{new Date(notice.at).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</time>
              {Number.isSafeInteger(attempts) && attempts > 0 && <> <span className="whitespace-nowrap">· {attempts} {attempts === 1 ? "intento" : "intentos"}</span></>}
            </span>
            {retry && <p>Próximo intento el <time dateTime={retry.toISOString()}>{retry.toLocaleString("es", { dateStyle: "short", timeStyle: "medium" })}</time>.</p>}
            {note && <p>{note}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export const TicketTracking = observer(({ ticket }: { ticket: Ticket }) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const { data, error, loading, reload } = useRemote(() => operationStore.run((token, role, businessId) =>
    operationApi.tracking(token, role, businessId, ticket.id)), [ticket.id, ticket.status]);
  const trackDelivery = data?.simulated === false && data.whatsappConsent;
  const pending = data?.notices?.some(({ status }) => status === "queued" || status === "sending");
  useEffect(() => {
    if (loading || (!pending && ticket.status !== "waiting" && !(trackDelivery && ticket.status === "attending"))) return;
    const timer = window.setInterval(() => { if (!document.hidden) reload(); }, trackDelivery || pending ? 10000 : 30000);
    return () => window.clearInterval(timer);
  }, [ticket.status, trackDelivery, pending, loading, reload]);

  const run = async (action: "simulate" | "link" | "copy") => {
    setBusy(true);
    setFeedback("");
    try {
      if (action === "simulate") {
        const result = await operationStore.run((token, role, id) => operationApi.simulateTracking(token, role, id, ticket.id));
        setFeedback(result.recorded ? "Aviso simulado. Puedes verlo en el historial." : "Ya simulaste este aviso. La fila sigue igual.");
        reload();
      } else if (action === "link") {
        const result = await operationStore.run((token, role, id) => operationApi.trackingLink(token, role, id, ticket.id));
        setLink({ url: window.location.origin + "/turnos/seguimiento#" + result.token, expiresAt: result.expiresAt });
      } else if (link) {
        await navigator.clipboard.writeText(link.url);
        setFeedback("Enlace copiado.");
      }
    } catch (reason) {
      setFeedback(action === "copy" ? "Abre la vista del cliente para copiar el enlace desde el navegador." : operationErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  if (error) return <p className="nt-track-feedback">No pudimos actualizar el seguimiento. <button type="button" className="nd-text-button" onClick={reload}>Reintentar</button></p>;
  if (!data) return <p className="nt-track-feedback">Consultando la fila…</p>;
  const { snapshot, messages, preview, simulated, notices = [], whatsappConsent } = data;
  const active = ticket.status === snapshot.status && !!preview;
  if (!active && !messages.length && !notices.length) return null;

  return (
    <section className="nt-track" aria-label="Seguimiento del turno">
      <header>
        <h3><ChatBubbleLeftEllipsisIcon aria-hidden="true" />Seguimiento por WhatsApp</h3>
        {simulated && <Badge color="purple">Simulación</Badge>}
      </header>
      {(!simulated || notices.length > 0) && <div className="nt-track-channel">
        <div className="nt-track-channel-title">
          <h4>Avisos automáticos</h4>
          <Button size="sm" variant="ghost" className="nd-text-button" startIcon={<ArrowPathIcon aria-hidden="true" />} onClick={reload} disabled={loading}>
            Actualizar
          </Button>
        </div>
        <div aria-live="polite" aria-busy={loading}>
          {notices.length ? <NoticeList notices={notices} /> : (
            <p className="nt-track-note">{whatsappConsent
              ? "Aún no hay avisos registrados para este turno."
              : "El negocio no tiene autorización para enviar avisos de este turno."}</p>
          )}
        </div>
      </div>}
      {active && <>
        {snapshot.ahead !== null && <div className="nt-track-stats">
          <div>Atendiendo<strong>{snapshot.serving.join(", ") || "—"}</strong></div>
          <div>Posición<strong>{snapshot.ahead + 1}</strong></div>
          <div>Espera aprox.<strong>{snapshot.estimatedMinutes === null ? "Por definir" : snapshot.estimatedMinutes + " min"}</strong></div>
        </div>}
        <div className="nt-track-preview">
          <h4>Vista previa de la simulación</h4>
          <div className="nt-track-chat">
            <p key={preview} aria-live="polite">{preview}</p>
          </div>
          <p className="nt-track-note">«Simular aviso» guarda la vista previa sin enviar mensajes al cliente.</p>
        </div>
        <div className="nt-track-actions">
          <button type="button" className="nd-primary" onClick={() => void run("simulate")} disabled={busy}>Simular aviso</button>
          <button type="button" className="nd-secondary" disabled={busy} onClick={() => void run(link ? "copy" : "link")}>
            <LinkIcon />{link ? "Copiar enlace" : "Crear enlace privado"}
          </button>
        </div>
        {link && <div className="nt-track-link">
          <a href={link.url} rel="noreferrer" target="_blank">Ver como cliente <ArrowTopRightOnSquareIcon /></a>
          <small>Vence el {new Date(link.expiresAt).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</small>
        </div>}
      </>}
      {feedback && <p className="nt-track-note" role="status">{feedback}</p>}
      {!!messages.length && <details>
        <summary>Avisos simulados ({messages.length})</summary>
        <ol>
          {messages.map(({ kind, text, at }) => (
            <li key={kind + at}>
              <div><strong>{labels[kind]}</strong><time dateTime={at}>{new Date(at).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</time></div>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </details>}
    </section>
  );
});
