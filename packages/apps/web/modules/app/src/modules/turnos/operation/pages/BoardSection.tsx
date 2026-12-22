import { observer } from "mobx-react-lite";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Badge, Empty, Icon, InfoBox, PageHeading, toastStore } from "@/modules/business-dashboard/public";
import { turnosApi } from "../../api/turnosApi";
import type { QueueMode, TurnosQueue } from "../../types";
import { loadQueueBoard, operationApi, type AutomaticAction } from "../api/operationApi";
import { AutomaticPanel } from "../components/AutomaticPanel";
import { previewChange, type BoardChange } from "../components/boardMoves";
import { TicketBoard } from "../components/TicketBoard";
import { customerName } from "../format";
import { useAct } from "../hooks/useAct";
import { useRemote } from "../hooks/useRemote";
import { operationErrorMessage } from "../messages";
import { operationStore } from "../stores/operation.store";
import type { Ticket } from "../types";
import { base } from "./DashboardSection";
import { TicketDetail } from "./TicketsSection";
/** Lo que se reenvía al servidor al cambiar solo el modo de una fila: todo lo demás queda como está. */
function bodyWith(queue: TurnosQueue, mode: QueueMode) {
  return {
    name: queue.name,
    mode,
    averageMinutes: queue.averageMinutes,
    color: queue.color,
    overrides: { ...queue.overrides },
    fields: queue.fields.map((field) => ({ id: field.id, label: field.label, type: field.type, required: field.required, options: field.options })),
  };
}
/** El tablero de una fila: esperando, atendiendo y completados de hoy, con llamar, atender y terminar. */
export const BoardSection = observer(({ queueId }: { queueId: string | undefined }) => {
  const store = operationStore;
  const navigate = useNavigate();
  const { act, busy } = useAct();
  const [changingMode, setChangingMode] = useState(false);
  const [search, setSearch] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const queue = queueId ? store.queueById(queueId) : undefined;
  const canWork = store.can("my-turns");
  const [pending, setPending] = useState<{ change?: BoardChange; revision: number } | null>(null);
  const revision = store.revision;
  const board = useRemote(
    async () => queue && {
      ...await store.run((token, role, businessId) => loadQueueBoard(token, role, businessId, queue.id, queue.mode)),
      revision,
    },
    [queueId, queue?.mode],
    Boolean(queue) && canWork,
  );
  if (!queue || !queueId) {
    return (
      <>
        <PageHeading eyebrow="TURNOS · TU OPERACIÓN" title="Esta fila no está disponible." description="Revisa tus filas asignadas para continuar." />
        <div id="nd-content">
          <Empty
            title="Sin acceso a esta fila"
            text="Solo puedes abrir filas que correspondan a tu acceso."
            action={
              <button type="button" className="nd-primary" onClick={() => navigate(base(store.businessId, "queues"))}>
                Ver mis filas
              </button>
            }
          />
        </div>
      </>
    );
  }
  const data = board.data;
  // Keep the preview until a read started after the mutation succeeds, even during a live refresh.
  const saving = pending && data && !board.error && data.revision <= pending.revision ? pending : null;
  const change = saving?.change;
  const cards = data && change ? previewChange(data, change) : data;
  const waiting = cards?.waiting ?? [];
  const current = change?.type === "call"
    ? cards?.attending.find(ticket => ticket.id === change.id) ?? null
    : change?.type === "complete" ? null : data?.current ?? null;
  const session = data?.automatic?.sessions.find(item => item.queueId === queueId);
  const updating = busy || !!saving || changingMode;
  const disabled = updating || data?.mode !== queue.mode || !!board.error;
  const next = waiting[0];
  const paused = queue.status === "paused";
  function sync(request: Promise<unknown>, preview?: BoardChange) {
    setPending({ change: preview, revision: Infinity });
    void request.then(result => {
      if (result === null) {
        setPending(null);
        board.reload();
      } else {
        // useAct schedules a single refresh together with the live event.
        setPending({ change: preview, revision: store.revision });
      }
    });
  }
  const control = (action: AutomaticAction) => sync(act(() => store.run((token, role, businessId) =>
    operationApi.control(token, role, businessId, queue.id, action, action === "recall" || action === "arrived" ? current?.id : undefined),
  )));
  const call = (ticket: Ticket) => sync(
    act(() => store.run((token, role, businessId) => operationApi.act(token, role, businessId, ticket.id, "call")),
      (result) => `${result.ticket.code} pasó a atención.`),
    { type: "call", id: ticket.id },
  );
  const callNext = () => sync(
    act(() => store.run((token, role, businessId) => operationApi.callNext(token, role, businessId, queue.id)),
      (result) => `${result.ticket.code} pasó a atención.`),
  );
  const finish = (ticket: Ticket, action: "complete" | "no-show") => sync(
    act(
      () => store.run((token, role, businessId) => operationApi.act(token, role, businessId, ticket.id, action)),
      (result) => (action === "no-show" ? `${result.ticket.code} quedó como ausente.` : result.next ? `Turno completado. ${result.next.code} pasó a atención.` : "Turno completado."),
    ),
    action === "complete" && queue.mode === "manual" ? { type: "complete", id: ticket.id } : undefined,
  );
  const move = (ticket: Ticket, beforeTicketId: string | null) => sync(
    act(
      () => store.run((token, role, businessId) => operationApi.move(token, role, businessId, ticket.id, beforeTicketId)),
      (result) => { if (result.moved) return `${ticket.code} cambió de posición en la fila.`; },
    ),
    { type: "move", id: ticket.id, beforeTicketId },
  );
  const setMode = async (mode: QueueMode) => {
    const source = store.config?.queues.find((item) => item.id === queue.id);
    if (!source || source.mode === mode || updating) return;
    setChangingMode(true);
    try {
      const state = await store.run((token) => turnosApi.updateQueue(token, store.businessId, queue.id, bodyWith(source, mode)));
      store.applyConfig(state);
      store.bump();
      toastStore.announce("Modo de atención actualizado.");
    } catch (error) {
      toastStore.announce(operationErrorMessage(error));
    } finally {
      setChangingMode(false);
    }
  };
  return (
    <>
      <PageHeading
        eyebrow="TURNOS · TU OPERACIÓN"
        title={queue.name}
        description={`${waiting.length} ${waiting.length === 1 ? "persona esperando" : "personas esperando"} · ${paused ? "Recepción de turnos en pausa" : "Fila activa"}`}
        actions={
          <>
            <button type="button" className="nd-secondary" onClick={() => navigate(base(store.businessId, "queues"))}>
              Volver a filas
            </button>
            {store.can("create-turn") && !paused ? (
              <button type="button" className="nd-primary" onClick={() => navigate(`${base(store.businessId, "create")}?queue=${queue.id}`)}>
                Crear turno aquí
              </button>
            ) : null}
          </>
        }
      />
      <div id="nd-content">
        {canWork && board.error && (
          <InfoBox title="No pudimos actualizar la fila">
            {board.error} <button type="button" className="nd-secondary" onClick={board.reload}>Reintentar</button>
          </InfoBox>
        )}
        <div className="nd-board-meta">
          <Badge color="purple">{`Prefijo ${queue.effective.prefix || "numérico"}`}</Badge>
          <Badge color={queue.mode === "auto" ? "orange" : ""}>{queue.mode === "auto" ? "Atención automática" : "Atención manual"}</Badge>
          <Badge color="blue">{`${queue.averageMinutes} min por atención`}</Badge>
          <Badge color="orange">{`Urgente desde ${queue.effective.urgentMinutes} min`}</Badge>
          {store.isAdmin ? (
            <div className="nd-segmented" role="group" aria-label={`Modo de atención de ${queue.name}`}>
              <button type="button" disabled={updating} aria-pressed={queue.mode === "auto"} onClick={() => void setMode("auto")}>
                Automático
              </button>
              <button type="button" disabled={updating} aria-pressed={queue.mode === "manual"} onClick={() => void setMode("manual")}>
                Manual
              </button>
            </div>
          ) : null}
        </div>
        {!canWork ? (
          <InfoBox title="Solo el resumen">Tu perfil puede ver el estado de esta fila, pero no incluye la vista «Mis turnos» para atender a las personas.</InfoBox>
        ) : (
          <>
            {queue.mode === "auto" ? (
              <AutomaticPanel queue={queue} session={session} serverTime={data?.automatic?.serverTime}
                current={current} next={next} disabled={disabled} control={control} finish={finish} live={store.live} />
            ) : (
            <div className="nd-operation-bar">
              <div>
                <h3>{current ? `Atendiendo ${current.code} · ${customerName(current)}` : "Sin turno en atención"}</h3>
                <p>
                  {next
                      ? `Siguiente en fila: ${next.code}`
                      : "No hay personas esperando."}
                </p>
              </div>
              <div className="nd-row-actions">
                {!current && next ? (
                  <button type="button" className="nd-primary" disabled={disabled} onClick={callNext}>
                    Llamar siguiente
                  </button>
                ) : null}
                {current ? (
                  <>
                    <button type="button" className="nd-primary" disabled={disabled} onClick={() => finish(current, "complete")}>
                      Terminar turno
                    </button>
                    <button type="button" className="nd-secondary" disabled={disabled} onClick={() => finish(current, "no-show")}>
                      No asistió
                    </button>
                  </>
                ) : null}
              </div>
            </div>
            )}
            <div className="nd-input-search" style={{ marginBottom: 22 }}>
              <Icon name="search" />
              <input type="search" aria-label="Buscar en esta fila" placeholder="Buscar por nombre o número de turno" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <TicketBoard
              manual={queue.mode === "manual"}
              waiting={waiting}
              attending={cards?.attending ?? []}
              completed={cards?.completed ?? []}
              currentId={current?.id ?? null}
              urgentMinutes={queue.effective.urgentMinutes}
              search={search}
              busy={disabled}
              onDetail={setDetailId}
              onCall={call}
              onComplete={(ticket) => finish(ticket, "complete")}
              onMove={move}
            />
          </>
        )}
      </div>
      <TicketDetail ticketId={detailId} onClose={() => setDetailId(null)} />
    </>
  );
});
