import { useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { ArrowTopRightOnSquareIcon, ChatBubbleLeftEllipsisIcon, LinkIcon } from "@heroicons/react/24/outline";
import { operationApi } from "../api/operationApi";
import { useRemote } from "../hooks/useRemote";
import { operationErrorMessage } from "../messages";
import { operationStore } from "../stores/operation.store";
import type { Ticket } from "../types";
import "./ticket-tracking.css";

const labels = {
  created: "Turno creado", approaching: "Quedan dos", next: "Siguiente turno",
  called: "Llamado", recalled: "Nuevo llamado", update: "Actualización manual",
};

export const TicketTracking = observer(({ ticket }: { ticket: Ticket }) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const { data, error, reload } = useRemote(() => operationStore.run((token, role, businessId) =>
    operationApi.tracking(token, role, businessId, ticket.id)), [ticket.id, ticket.status]);
  useEffect(() => {
    if (ticket.status !== "waiting") return;
    const timer = window.setInterval(() => { if (!document.hidden) reload(); }, 30000);
    return () => window.clearInterval(timer);
  }, [ticket.status, reload]);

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
  const { snapshot, messages, preview } = data;
  const active = ticket.status === snapshot.status && !!preview;
  if (!active && !messages.length) return null;

  return (
    <section className="nt-track" aria-label="Seguimiento del turno">
      <header>
        <h3><ChatBubbleLeftEllipsisIcon />Seguimiento por WhatsApp</h3>
        <span>Simulación</span>
      </header>
      {active && <>
        {snapshot.ahead !== null && <div className="nt-track-stats">
          <div>Atendiendo<strong>{snapshot.serving.join(", ") || "—"}</strong></div>
          <div>Posición<strong>{snapshot.ahead + 1}</strong></div>
          <div>Espera aprox.<strong>{snapshot.estimatedMinutes === null ? "Por definir" : snapshot.estimatedMinutes + " min"}</strong></div>
        </div>}
        <div className="nt-track-chat">
          <p key={preview} aria-live="polite">{preview}</p>
        </div>
        <p className="nt-track-note">{ticket.customer.phone ? "Vista previa para •••• " + ticket.customer.phone.slice(-4) + ". " : "Sin teléfono registrado. "}No se envían mensajes reales.</p>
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
