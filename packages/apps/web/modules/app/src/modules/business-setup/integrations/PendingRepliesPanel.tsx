import { useEffect, useId, useRef, useState } from "react";
import { ArrowPathIcon, ArrowUturnLeftIcon, CheckCircleIcon, ChevronRightIcon, InboxIcon, UserIcon } from "@heroicons/react/24/outline";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Button } from "@/elements/ui/button";
import { ModuleIcon } from "../components/ModuleIcon";
import { usePendingReplies } from "./usePendingReplies";
import { replyModuleNames, type PendingReply, type ReplyModule } from "./whatsapp";

interface MessageProps {
  item: PendingReply;
  dates: Intl.DateTimeFormat;
}

function Message({ item, dates, full = false }: MessageProps & { full?: boolean }) {
  return (
    <div className="wa-reply">
      <div className="wa-actions">
        <strong><bdi>{item.senderLabel}</bdi></strong>
        <time dateTime={item.at}>{dates.format(new Date(item.at))}</time>
        {item.advisor && <span><UserIcon aria-hidden="true" />Solicita asesor</span>}
        {item.messageCount && item.messageCount > 1 && <small>{item.messageCount} mensajes</small>}
        {item.quoted && <span><ArrowUturnLeftIcon aria-hidden="true" />Cita un mensaje</span>}
      </div>
      <p dir="auto" tabIndex={full ? 0 : undefined}>{item.text}</p>
    </div>
  );
}

interface DialogProps extends MessageProps {
  modules: ReplyModule[];
  saving: boolean;
  close: () => void;
  assign: (module: ReplyModule) => void;
  closeConversation: () => void;
}

export function AssignReplyDialog({ item, dates, modules, saving, close, assign, closeConversation }: DialogProps) {
  const title = useId();
  const [destination, setDestination] = useState<ReplyModule>();
  const [closing, setClosing] = useState(false);
  if (closing) return (
    <ConfigModal className="wa-dialog wa-assign" open labelledBy={title} onClose={() => { if (!saving) setClosing(false); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (!saving) closeConversation(); }}>
        <h2 id={title}>¿Cerrar la conversación?</h2>
        <Message item={item} dates={dates} full />
        <p>Se cerrará toda la conversación con este contacto. La solicitud de asesor saldrá de los pendientes.
          No se enviará ningún mensaje.</p>
        <div className="wa-actions">
          <Button variant="outline" className="bs-btn-secondary" disabled={saving} onClick={() => setClosing(false)}>Volver</Button>
          <Button type="submit" className="wa-primary" loading={saving}>Confirmar cierre</Button>
        </div>
      </form>
    </ConfigModal>
  );
  return (
    <ConfigModal className="wa-dialog wa-assign" open labelledBy={title} onClose={() => { if (!saving) close(); }}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (destination && !saving) assign(destination);
      }}>
        <h2 id={title}>{item.advisor ? "Gestionar conversación" : "Asignar respuesta"}</h2>
        <Message item={item} dates={dates} full />
        {modules.length ? (
          <fieldset disabled={saving}>
            <legend>Módulo de destino</legend>
            <div className="wa-destinations">
              {modules.map((module) => (
                <label key={module}>
                  <ModuleIcon id={module} />
                  {replyModuleNames[module]}
                  <input type="radio" name="module" value={module} required checked={destination === module}
                    onChange={() => setDestination(module)} />
                </label>
              ))}
            </div>
            <p>{item.advisor ? "Se asignará toda la conversación al módulo elegido." : "La asignación solo elige el módulo."}
              {" "}No crea ni vincula un turno o pedido concreto ni envía mensajes al cliente.</p>
          </fieldset>
        ) : <p>Este negocio necesita un módulo habilitado para asignar la respuesta.</p>}
        {item.advisor && (
          <Button variant="outline" className="bs-btn-secondary" disabled={saving} onClick={() => setClosing(true)}>
            Cerrar conversación
          </Button>
        )}
        <div className="wa-actions">
          <Button variant="outline" className="bs-btn-secondary" disabled={saving} onClick={close}>
            {modules.length || item.advisor ? "Cancelar" : "Cerrar"}
          </Button>
          {!!modules.length && (
            <Button type="submit" className="wa-primary" disabled={!destination} loading={saving}>
              Confirmar asignación
            </Button>
          )}
        </div>
      </form>
    </ConfigModal>
  );
}

export function PendingRepliesPanel({ businessId, dates }: { businessId: string; dates: Intl.DateTimeFormat }) {
  const { data, busy, notice, error, refresh, assign, closeConversation } = usePendingReplies(businessId);
  const [selected, setSelected] = useState<string | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const title = useId();
  const item = data?.items.find((entry) => entry.id === selected);

  useEffect(() => {
    if (selected || !trigger.current) return;
    const target = trigger.current.isConnected ? trigger.current : heading.current ?? alert.current;
    trigger.current = null;
    target?.focus();
  }, [selected]);

  if (!data?.connected && !error && !notice) return null;
  const update = (
    <Button variant="outline" className="bs-btn-secondary bs-btn-sm" startIcon={<ArrowPathIcon aria-hidden="true" />}
      disabled={!!busy} loading={busy === "refresh"} onClick={() => void refresh()}>Actualizar respuestas</Button>
  );
  const feedback = (
    <>
      {notice && <p className="wa-assigned" role="status"><CheckCircleIcon aria-hidden="true" />{notice}</p>}
      {error && <p ref={alert} tabIndex={-1} className="wa-error" role="alert">{error}</p>}
    </>
  );
  if (!data?.connected) return <div className="wa-row">{feedback}{!data && update}</div>;
  const { total, modules, items } = data;

  return (
    <section className="wa-card wa-pending" aria-labelledby={title} aria-busy={!!busy}>
      <div className="wa-row">
        <div className="wa-actions">
          <h2 id={title} ref={heading} tabIndex={-1}><InboxIcon aria-hidden="true" />Respuestas por asignar</h2>
          <span className="wa-pending-count">{total}</span>
        </div>
        {update}
      </div>
      {feedback}
      {!total ? <p>Estás al día. No hay respuestas pendientes.</p> : (
        <>
          <p>
            {modules.length
              ? "Revisa cada mensaje y elige qué módulo debe recibirlo. Asignar una respuesta no envía mensajes."
              : "Puedes revisar los mensajes. Para asignarlos, habilita Turnos o Pedidos en este negocio."}
            {total > items.length && ` Se muestran ${items.length} de ${total}. Al asignar una respuesta aparecerá la siguiente.`}
          </p>
          <ol className="wa-pending-list" aria-label="Mensajes pendientes">
            {items.map((entry, index) => (
              <li key={entry.id}>
                <Message item={entry} dates={dates} />
                <Button variant="outline" className="bs-btn-secondary bs-btn-sm" disabled={!!busy}
                  endIcon={<ChevronRightIcon aria-hidden="true" />} onClick={() => {
                    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                    setSelected(entry.id);
                  }}>
                  Revisar<span className="sr-only"> respuesta {index + 1} de {entry.senderLabel}</span>
                </Button>
              </li>
            ))}
          </ol>
        </>
      )}
      {item && <AssignReplyDialog key={item.id} item={item} dates={dates} modules={modules}
        saving={busy === "assign" || busy === "close"} close={() => setSelected(null)}
        closeConversation={async () => { await closeConversation(item.id); setSelected(null); }}
        assign={async (module) => { await assign(item.id, module); setSelected(null); }} />}
    </section>
  );
}
