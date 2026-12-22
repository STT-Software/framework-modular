import { useEffect, useRef, useState } from "react";
import { BellIcon, CheckIcon, ClockIcon, PauseIcon, PlayIcon, StopIcon } from "@heroicons/react/24/outline";
import { customerName } from "../format";
import type { AutomaticAction, AutomaticSession } from "../api/operationApi";
import type { QueueInfo } from "../stores/operation.store";
import type { Ticket } from "../types";
import { chime } from "../display/useCallSound";
import "./automatic-panel.css";

interface Props {
  queue: QueueInfo;
  session?: AutomaticSession;
  serverTime?: string;
  current: Ticket | null;
  next?: Ticket;
  disabled: boolean;
  live: boolean;
  control: (action: AutomaticAction) => void;
  finish: (ticket: Ticket, action: "complete" | "no-show") => void;
}
export const sessionLabels = { stopped: "Detenida", paused: "En pausa", waiting: "Esperando clientes", active: "Activa" };

function duration(seconds: number) {
  const digits = (value: number) => String(value).padStart(2, "0");
  return digits(Math.floor(seconds / 60)) + ":" + digits(seconds % 60);
}

export function AutomaticPanel({ queue, session, serverTime, current, next, disabled, live, control, finish }: Props) {
  const rules = queue.automation;
  const state = session?.state ?? "stopped";
  const running = state === "active" || state === "waiting";
  const arrived = session?.ticketId === current?.id && !!session?.arrived;
  const [now, setNow] = useState(Date.now);
  const sound = useRef<AudioContext | null>(null);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const offset = serverTime ? Date.parse(serverTime) - Date.now() : 0;
    const tick = () => setNow(Date.now() + offset);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [serverTime]);
  useEffect(() => () => { void sound.current?.close(); }, []);
  useEffect(() => {
    const called = current?.lastCalledAt ?? null;
    if (called && called !== previous.current && rules.playSound && sound.current?.state === "running") chime(sound.current);
    previous.current = called;
  }, [current?.lastCalledAt, rules.playSound]);
  const enableSound = () => {
    if (rules.playSound && typeof AudioContext !== "undefined") {
      try { void (sound.current ??= new AudioContext()).resume().catch(() => undefined); } catch { /* Audio is optional. */ }
    }
  };
  const elapsed = current?.calledAt ? Math.max(0, Math.floor((now - Date.parse(current.calledAt)) / 1000)) : 0;
  const overdue = elapsed > queue.averageMinutes * 60;
  const remaining = session?.nextAt ? Math.max(0, Math.ceil((Date.parse(session.nextAt) - now) / 1000)) : null;
  const recallIn = current?.lastCalledAt && rules.recallSeconds && running && !arrived
    ? Math.max(0, Math.ceil((Date.parse(current.lastCalledAt) + rules.recallSeconds * 1000 - now) / 1000)) : null;
  const available = current && current.recallCount < rules.maxRecalls;
  return (
    <section className="nt-auto-panel" aria-label="Atención automática" onClickCapture={enableSound}>
      <header>
        <div className="nt-auto-status" data-state={state} role="status">{sessionLabels[state]}</div>
        <div className="nt-auto-controls">
          {running && <button type="button" className="nd-secondary" disabled={disabled} onClick={() => control("pause")}><PauseIcon />Pausar</button>}
          {state === "paused" && <button type="button" className="nd-primary" disabled={disabled} onClick={() => control("resume")}><PlayIcon />Reanudar</button>}
          {state !== "stopped" && <button type="button" className="nd-secondary" disabled={disabled} onClick={() => control("stop")}><StopIcon />Detener</button>}
        </div>
      </header>
      <div className="nt-auto-summary">
        <div>
          <small>ATENDIENDO</small>
          <strong key={current?.id}>{current?.code ?? "Sin turno"}</strong>
          <p>{current ? customerName(current) : state === "paused" ? "Reanuda para seguir llamando." : running ? "A la espera del siguiente llamado." : "Inicia la atención cuando estés disponible."}</p>
        </div>
        <div>
          <small>SIGUIENTE</small>
          <strong key={next?.id}>{next?.code ?? "Sin espera"}</strong>
          <p>{next ? customerName(next) : "Nadie en la fila"}</p>
        </div>
        {current && <div className={overdue ? "is-overdue" : ""}>
          <small>TIEMPO DE ATENCIÓN</small>
          <strong><ClockIcon />{duration(elapsed)}</strong>
          <p>{overdue ? "Superaste el tiempo estimado" : "Tiempo estimado"} · {queue.averageMinutes} min</p>
        </div>}
      </div>
      {running && !live && <p role="alert">Reconectando con la fila. Los llamados pendientes continuarán al recuperar la conexión.</p>}
      {remaining !== null && <div className="nt-auto-count">
        <strong>{remaining ? `Próximo llamado en ${remaining} s` : "Preparando el llamado…"}</strong>
        <progress aria-label="Tiempo hasta el siguiente llamado" max={Math.max(1, rules.delaySeconds)} value={remaining} />
        <button type="button" className="nd-secondary" disabled={disabled} onClick={() => control("now")}>Llamar ahora</button>
      </div>}
      {current && !arrived && (rules.maxRecalls > 0 || rules.recallSeconds > 0) &&
        <p className="nt-recall-note" role="status">
          {available ? `Rellamados · ${current.recallCount} de ${rules.maxRecalls}` : "Sin rellamados disponibles. Confirma la llegada o marca la ausencia."}
          {available && recallIn !== null && ` · Próximo aviso en ${recallIn} s`}
        </p>}
      {arrived && current && <p className="nt-recall-note">Llegada confirmada</p>}
      {(state === "stopped" || current) && <div className="nt-auto-controls">
        {state === "stopped" && <button className="nd-primary" type="button" disabled={disabled || (!next && !current && !rules.callOnArrival)} onClick={() => control("start")}><PlayIcon />Iniciar atención automática</button>}
        {current && <>
          <button type="button" className="nd-primary" disabled={disabled} onClick={() => finish(current, "complete")}><CheckIcon />Completar</button>
          {!arrived && <>
            {(rules.recallSeconds > 0 || current.recallCount > 0) && <button className="nd-secondary" type="button" disabled={disabled} onClick={() => control("arrived")}>Ya llegó</button>}
            {available && <button className="nd-secondary" type="button" disabled={disabled} onClick={() => control("recall")}><BellIcon />Volver a llamar</button>}
            <button className="nd-secondary" type="button" disabled={disabled} onClick={() => finish(current, "no-show")}>No asistió</button>
          </>}
        </>}
      </div>}
    </section>
  );
}
