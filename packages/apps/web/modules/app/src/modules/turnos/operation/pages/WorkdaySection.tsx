import { observer } from "mobx-react-lite";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { AppDialog, Badge, CardHeading, InfoBox, PageHeading, Stat, toastStore } from "@/modules/business-dashboard/public";
import { operationApi } from "../api/operationApi";
import { useRemote } from "../hooks/useRemote";
import { operationErrorMessage } from "../messages";
import { operationStore as store } from "../stores/operation.store";
import type { Workday, WorkdayQueue } from "../types";
import "./workday.css";

function useDayStatus() {
  const remote = useRemote(() => store.run(operationApi.workdayStatus), [store.businessId, store.role]);
  const data = remote.data;
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(remote.reload, Math.max(100, Date.parse(data.nextDayAt) - Date.parse(data.serverTime) + 100));
    return () => clearTimeout(timer);
  }, [data, remote.reload]);
  return data;
}

export const WorkdayBanner = observer(({ section, children }: { section: string; children: ReactNode }) => {
  const data = useDayStatus();
  return <>{data?.closed && <InfoBox title="Jornada cerrada">
    La emisión de turnos se habilita al comenzar el siguiente día del negocio o cuando un administrador reabre la jornada.
  </InfoBox>}{!(data?.closed && section === "create") && children}</>;
});

function QueueList({ queues, links }: { queues: WorkdayQueue[]; links?: boolean }) {
  return <div className="nd-table-wrap"><table className="nd-table"><thead><tr>
    {["Fila", "Emitidos hoy", "En espera", "En atención", "Completados", "Ausentes", "Cancelados"].map(col => <th key={col}>{col}</th>)}
  </tr></thead><tbody>{queues.map(q => <tr key={q.queueId}><td>{links && store.queueById(q.queueId)
    ? <Link className="nd-text-button" to={`../board/${q.queueId}`} relative="path">{q.name}</Link> : q.name}</td>
    {[q.created, q.waiting, q.attending, q.completed, q.noShow, q.cancelled].map((v, i) => <td key={i}>{v}</td>)}
  </tr>)}</tbody></table></div>;
}
function stamp(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("es-CO", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export const WorkdaySection = observer(() => {
  const status = useDayStatus();
  const remote = useRemote(() => store.run((token, _role, id) => operationApi.workday(token, id)), [store.businessId, status?.day]);
  const [review, setReview] = useState<Workday | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const data = remote.data;
  const sum = (rows: WorkdayQueue[], key: keyof Pick<WorkdayQueue, "created" | "waiting" | "attending" | "carried">) =>
    rows.reduce((acc, q) => acc + q[key], 0);
  const waiting = sum(data?.queues ?? [], "waiting");
  const attending = sum(data?.queues ?? [], "attending");
  const toCancel = sum(review?.queues ?? [], "waiting");
  async function submit() {
    if (!review || busy) return;
    if (!review.closed && toCancel && !confirm) {
      setError("Marca la casilla para confirmar la cancelación."); return;
    }
    setBusy(true);
    try {
      await store.run((token, _role, id) => operationApi.changeWorkday(token, id, {
        action: review.closed ? "reopen" : "close", review: review.review, cancelWaiting: confirm,
      }));
      toastStore.announce(review.closed ? "Jornada reabierta." : "Cierre registrado.");
      setReview(null); setError("");
    } catch (reason) { setError(operationErrorMessage(reason)); setReview(null); }
    finally { setBusy(false); remote.reload(); }
  }
  return <>
    <PageHeading eyebrow="TURNOS" title="Cierre de jornada" description="Revisa los resultados de las filas y registra el cierre del día." />
    <div className="nt-workday" id="nd-content">
      {remote.error && <InfoBox title="No se pudo actualizar la jornada">{remote.error} <button type="button" className="nd-text-button" onClick={remote.reload}>Reintentar</button></InfoBox>}
      {!review && error && <div role="alert"><InfoBox>{error}</InfoBox></div>}
      {!data && !remote.error && <p role="status">Cargando jornada…</p>}
      {data && <>
        <section className="nd-card nd-pad">
          <CardHeading title={data.day} description={data.timezone} right={<Badge color={data.closed ? "purple" : "green"}>{data.closed ? "Jornada cerrada" : "Jornada abierta"}</Badge>} />
          <div className="nt-close-metrics">
            <Stat icon="tickets" label="Emitidos hoy" value={sum(data.queues, "created")} foot="En todas las filas" />
            <Stat icon="users" label="En espera" value={waiting} foot={sum(data.queues, "carried") + " pendientes de días anteriores"} />
            <Stat icon="clock" label="En atención" value={attending} foot="En este momento" />
          </div>
          <div className="nt-close-actions">
            <p className="nd-muted">{data.closed ? "La emisión se habilitará al comenzar el próximo día local. También puedes reabrir hoy." : attending ? "Termina las atenciones en curso para habilitar el cierre." : "El cierre detiene las sesiones automáticas y la emisión de nuevos turnos."}</p>
            <button className="nd-primary" type="button" disabled={!!attending || busy || !!remote.error}
              onClick={() => { setConfirm(false); setError(""); setReview(data); }}>{data.closed ? "Reabrir jornada" : "Revisar cierre"}</button>
          </div>
        </section>
        {data.queues.length > 0 && <section className="nd-card nd-pad"><CardHeading title="Actividad por fila" description="Los resultados corresponden a turnos emitidos hoy. La espera y la atención incluyen pendientes anteriores." /><QueueList queues={data.queues} links /></section>}
        <section className="nd-card nd-pad"><CardHeading title="Últimos cierres" description="Cada registro conserva los resultados al momento de cerrar." />
          {data.history.length ? data.history.map(item => <details key={item.id}><summary>
            <strong>{stamp(item.at, item.timezone)}</strong> · {item.by} · {item.cancelledWaiting} cancelados por cierre
          </summary>
            {item.reopenedAt && <p>Reabierta por {item.reopenedBy} el {stamp(item.reopenedAt, item.timezone)}.</p>}
            {item.carried > 0 && <p>{item.carried} cancelados pertenecían a días anteriores.</p>}
            {item.queues.length ? <QueueList queues={item.queues} /> : <p>Jornada sin turnos.</p>}
          </details>) : <p className="nd-muted">Los cierres aparecerán aquí cuando confirmes el primero.</p>}
        </section>
      </>}
    </div>
    <AppDialog open={!!review} title={review?.closed ? "Reabrir jornada" : "Confirmar cierre de jornada"}
      submitLabel={review?.closed ? "Reabrir jornada" : "Cerrar jornada"} danger={!review?.closed} busy={busy}
      onClose={() => { if (!busy) setReview(null); }} onSubmit={submit} error={error}>
      {review?.closed ? <p>Se podrán emitir turnos nuevamente. Los turnos cancelados conservarán su estado.</p> : <>
        <p>Se cerrarán todas las filas para el día {review?.day} y se detendrán sus sesiones automáticas.</p>
        {toCancel > 0 && <label className="nt-close-check"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} />
          Autorizo cancelar los {toCancel} turnos en espera con el motivo «Cierre de jornada».</label>}
      </>}
    </AppDialog>
  </>;
});
