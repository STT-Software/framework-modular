import { ArrowPathIcon, ChatBubbleLeftRightIcon, PaperAirplaneIcon } from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import { cloudMenuLabels } from "./menu";
import { useWhatsAppCloudTest } from "./useWhatsAppCloudTest";
import { cloudReplyId, type CloudDeliveryStatus } from "./whatsapp";

const deliveryLabels: Record<CloudDeliveryStatus, string> = {
  queued: "En cola",
  sending: "Enviando",
  uncertain: "Envío sin confirmar",
  accepted: "Aceptada por Meta",
  sent: "Enviada",
  delivered: "Entregada",
  read: "Leída",
  failed: "Falló el envío",
};

export function CloudTestPanel({ businessId, dates }: { businessId: string; dates: Intl.DateTimeFormat }) {
  const { data, pending, error, refresh, reply } = useWhatsAppCloudTest(businessId);
  const update = (
    <Button variant="outline" className="bs-btn-secondary bs-btn-sm" startIcon={<ArrowPathIcon aria-hidden="true" />}
      disabled={!!pending} loading={pending === "refresh"} onClick={() => void refresh()}>Actualizar</Button>
  );
  if (error) return (
    <div className="wa-card">
      <div className="wa-row"><p className="wa-error" role="alert">{error}</p>{update}</div>
    </div>
  );
  if (!data?.enabled) return null;
  const { ready, lastInbound, outbound } = data;
  const replyId = cloudReplyId(data);

  return (
    <section className="wa-card wa-cloud" aria-labelledby="wa-cloud-heading" aria-busy={!!pending}>
      <div className="wa-row">
        <h2 id="wa-cloud-heading"><ChatBubbleLeftRightIcon aria-hidden="true" />Prueba real de Cloud API</h2>
        {update}
      </div>
      {!ready ? (
        <p>Pide al equipo técnico que registre la línea y el destinatario de prueba, configure las claves en el servidor
          y active el webhook de mensajes en Meta.</p>
      ) : !lastInbound && (
        <p>Envía un texto a la línea de prueba desde la cuenta de WhatsApp autorizada y pulsa Actualizar.
          Si el mensaje no aparece, revisa la suscripción al webhook de mensajes en Meta.</p>
      )}
      {(lastInbound || outbound) && (
        <div className="wa-cloud-messages">
          {lastInbound && (
            <div>
              <strong>Último mensaje de prueba</strong>
              <time dateTime={lastInbound.at}>{dates.format(new Date(lastInbound.at))}</time>
              <p className="wa-cloud-text" dir="auto">{lastInbound.text}</p>
              {lastInbound.menuState && (
                <span role="status" className="wa-status">{cloudMenuLabels[lastInbound.menuState]}</span>
              )}
            </div>
          )}
          {outbound ? (
            <div role="status">
              <strong>Estado de la respuesta</strong>
              <time dateTime={outbound.at}>{dates.format(new Date(outbound.at))}</time>
              <p className={outbound.status === "failed" ? "wa-error" : ""}>{deliveryLabels[outbound.status]}</p>
              {outbound.status === "uncertain" && <p>Pulsa Actualizar para comprobar el envío.</p>}
            </div>
          ) : replyId ? (
            <div>
              <strong>Enviarás esta respuesta</strong>
              <p>Recibimos tu mensaje de prueba en Necto.</p>
              <Button className="wa-primary" disabled={!!pending} loading={pending === "reply"}
                startIcon={<PaperAirplaneIcon aria-hidden="true" />} onClick={() => void reply(replyId)}>
                Responder por WhatsApp
              </Button>
            </div>
          ) : ready && !lastInbound?.menuState && (
            <p>Ya no puedes responder a este mensaje. Envía otro texto desde la cuenta autorizada y pulsa Actualizar.</p>
          )}
        </div>
      )}
    </section>
  );
}
