import { appointmentTime } from "../../domain/pipeline";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { observer } from "mobx-react-lite";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import { Label } from "@/elements/form/label";
import { Input } from "@/elements/form/input";
import { phonesMatch, type Conversation, type PipelineStageId } from "../../domain/conversationsDomain";
import {
  activeSale, displayTime, localTime, stageLabel, toInstant,
  type Opportunity, type OpportunityChange, type OpportunityCommand, type OpportunityEvent,
} from "../../domain/opportunity";
import { formatCOP, type Order } from "../../domain/order";
import type { ConversationsStore } from "../../stores/ConversationsStore";
import "./opportunity.css";

const actions: Record<OpportunityEvent["action"], string> = {
  estimate: "Estimación actualizada", open: "Oportunidad abierta", assignment: "Responsable asignado", signal: "Etapa calculada",
  move: "Movimiento manual", automatic: "Seguimiento automático", plan: "Plan actualizado",
  complete: "Acción completada", link: "Pedido vinculado", won: "Venta ganada", lost: "Oportunidad perdida",
  correct: "Resultado corregido",
};

function Timeline({ sale, timezone, orders, store }: { store: ConversationsStore; sale: Opportunity; timezone: string; orders: Order[] }) {
  return <section className="op-history" aria-label="Historial comercial">
    <h3>Historial comercial</h3>
    <ol>{[...sale.history].reverse().map(event => {
      const { after, before } = event;
      const order = orders.find(item => item.id === after.orderId);
      return <li key={event.operationId}>
        <strong>{actions[event.action]}</strong>
        <p>{event.actor.name} · {displayTime(event.at, timezone)}</p>
        {before?.stage !== after.stage && <p>{before && stageLabel(before.stage, store.stages) + " → "}{stageLabel(after.stage, store.stages)}</p>}
        {after.owner && before?.owner?.id !== after.owner.id && <p>Responsable · {after.owner.name}</p>}
        {after.nextAction && event.action === "plan" && <p>{after.nextAction.text} · {displayTime(after.nextAction.dueAt, timezone)}</p>}
        {order && before?.orderId !== order.id && <p>Pedido {order.code}</p>}
        {event.action === "signal" && after.manual && after.suggestedStage &&
          <p>Sugerida · {stageLabel(after.suggestedStage, store.stages)}. Se conservó la etapa manual.</p>}
        {event.action === "estimate" && <p>{after.estimate === undefined ? "Sin estimar" : formatCOP(after.estimate)}</p>}
        {event.reason && <p>{event.reason}</p>}
      </li>;
    })}</ol>
  </section>;
}

type Run = (change: OpportunityChange) => void;

function ActionGroup({ title, children }: { title: string; children: ReactNode }) {
  return <section className="op-section"><h3>{title}</h3>{children}</section>;
}

const AppointmentLinks = observer(function AppointmentLinks({ id, store }: { id: string; store: ConversationsStore }) {
  const visits = store.appointments?.filter(item => item.opportunityId === id);
  return <ActionGroup title="Citas de Agenda">
    {store.appointmentError ? <p role="alert">{store.appointmentError}</p> :
      store.appointments === null ? <p>Sin conexión con Agenda</p> :
      !visits ? <p>Consultando…</p> :
      !visits.length ? <p>No hay próximas citas disponibles para este teléfono.</p> : <>
        <p>Confirma la cita del contacto. Quitar el vínculo conserva la reserva. Horario de {store.timezone}.</p>
        {visits.map(item => <div key={item.id} className="op-line op-appointment">
          <div>
            <strong>{appointmentTime(item)}</strong>
            <p>{item.professional} · {item.status === "pending" ? "Pendiente" : "Confirmada"}</p>
            {item.linked && <p role="status">Vinculada al seguimiento</p>}
          </div>
          <Button size="sm" variant="outline" onClick={() => void store.setAppointment(item)}>
            {item.linked ? "Quitar vínculo" : "Vincular cita"}
          </Button>
        </div>)}
      </>}
    <Button size="sm" variant="outline" onClick={() => void store.loadAppointments()}>Actualizar agenda</Button>
  </ActionGroup>;
});

function Editor({ sale, store, orders, run }: {
  sale: Opportunity; store: ConversationsStore; orders: Order[]; run: Run;
}) {
  const [ownerId, setOwnerId] = useState(sale.owner?.id ?? "");
  const [amount, setAmount] = useState(String(sale.estimate ?? ""));
  const [task, setTask] = useState(sale.nextAction?.text ?? "");
  const [due, setDue] = useState(sale.nextAction ? localTime(sale.nextAction.dueAt, store.timezone) : "");
  const [stage, setStage] = useState(sale.stage);
  const [orderId, setOrderId] = useState(sale.orderId ?? "");
  const [closing, setClosing] = useState<"lost" | "won" | null>(null);
  const [reason, setReason] = useState("");
  const order = orders.find(item => item.id === sale.orderId);
  const canWin = order?.paid && order.stage !== "cancelled";
  const instant = due ? toInstant(due, store.timezone) : null;
  const validPlan = store.owners.some(owner => owner.id === ownerId)
    && ((!due && !task.trim() && !sale.nextAction) || (instant && task.trim()));

  return <>
    <ActionGroup title="Etapa comercial">
      <div className="op-line">
        <select aria-label="Mover a" value={stage} onChange={event => setStage(event.target.value as PipelineStageId)}>
          {store.stages.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <Button size="sm" disabled={stage === sale.stage && sale.manual} onClick={() => run({ action: "move", stage })}>
          {stage === sale.stage ? "Fijar etapa" : "Mover"}
        </Button>
      </div>
      {sale.manual && sale.suggestedStage && sale.suggestedStage !== sale.stage &&
        <p>Etapa sugerida · {stageLabel(sale.suggestedStage, store.stages)}. La etapa fijada se conserva hasta que la cambies.</p>}
      {sale.manual ? <Button size="sm" variant="outline" onClick={() => run({ action: "automatic" })}>Volver a automático</Button>
        : <p>La etapa se calcula según la conversación y el pedido vinculado.</p>}
    </ActionGroup>
    <ActionGroup title="Próxima acción">
      <div><Label htmlFor="op-owner">Responsable comercial</Label>
        <select id="op-owner" value={ownerId} onChange={event => setOwnerId(event.target.value)}>
          <option value="">Selecciona un responsable</option>
          {store.owners.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </div>
      <div><Label htmlFor="op-task">Acción pendiente</Label>
        <Input id="op-task" maxLength={200} placeholder="Ej. Confirmar la cotización" value={task} onChange={event => setTask(event.target.value)} />
      </div>
      <div><Label htmlFor="op-due">Vencimiento · {store.timezone}</Label>
        <Input type="datetime-local" id="op-due" value={due} onChange={event => setDue(event.target.value)} />
        {due && !instant && <p role="alert">Selecciona una hora válida en la zona del negocio.</p>}
      </div>
      <div className="op-line">
        <Button size="sm" disabled={!validPlan} onClick={() => run({
          action: "plan", ownerId, ...(instant && { dueAt: instant, task: task.trim() }),
        })}>Guardar seguimiento</Button>
        {sale.nextAction && <Button size="sm" variant="outline" onClick={() => run({ action: "complete" })}>Completar acción</Button>}
      </div>
    </ActionGroup>
    <AppointmentLinks id={sale.id} store={store} />
    <ActionGroup title="Valor estimado">
      <Label htmlFor="op-estimate">Estimación en pesos colombianos</Label>
      <Input id="op-estimate" type="number" min="0" max="999999999999" step={1} placeholder="Sin estimar" value={amount}
        maxLength={12} onChange={event => setAmount(event.target.value)} />
      <p>El pedido vigente tiene prioridad. Deja el campo vacío para quitar la estimación.</p>
      {amount && !/^\d{1,12}$/.test(amount) && <p role="alert">Usa hasta 12 dígitos sin separadores.</p>}
      <Button size="sm" variant="outline" disabled={!/^\d{0,12}$/.test(amount) || amount === String(sale.estimate ?? "")}
        onClick={() => run({ action: "estimate", estimate: amount ? Number(amount) : null })}>Guardar estimación</Button>
    </ActionGroup>
    <ActionGroup title="Pedido y resultado">
      {order && <p>Pedido {order.code} · {order.stage === "cancelled" ? "Cancelado" : order.paid ? "Pagado" : "Pendiente de pago"}</p>}
      {!!orders.length && <div className="op-line">
        <select aria-label="Pedido principal" value={orderId} onChange={event => setOrderId(event.target.value)}>
          <option value="">Selecciona un pedido</option>
          {orders.map(item => <option key={item.id} disabled={item.stage === "cancelled"} value={item.id}>{item.code} · {item.customerName}</option>)}
        </select>
        <Button size="sm" variant="outline" disabled={!orderId || orderId === sale.orderId} onClick={() => run({ action: "link", orderId })}>Vincular</Button>
      </div>}
      {!canWin && <p>Para ganar la oportunidad, vincula un pedido con el pago completo registrado en Pedidos.</p>}
      {!closing ? <div className="op-line">
        <Button size="sm" disabled={!canWin} onClick={() => setClosing("won")}>Marcar como ganada</Button>
        <Button size="sm" variant="outline" onClick={() => setClosing("lost")}>Marcar como perdida</Button>
      </div> : <>
        <p>El cierre finaliza la tarea pendiente. El chat, el pedido y los cobros conservan su estado.</p>
        {closing === "lost" && order && order.stage !== "cancelled" && order.stage !== "delivered" &&
          <p>Hay un pedido activo. Revisa su estado en Pedidos si el cliente desistió.</p>}
        {closing === "lost" && <div><Label htmlFor="op-reason">Motivo de pérdida</Label>
          <Input id="op-reason" value={reason} maxLength={400} onChange={event => setReason(event.target.value)} /></div>}
        <div className="op-line">
          <Button size="sm" disabled={closing === "lost" ? !reason.trim() : !canWin}
            onClick={() => run(closing === "won" ? { action: "won" } : { action: "lost", reason: reason.trim() })}>Confirmar cierre</Button>
          <Button variant="ghost" size="sm" onClick={() => setClosing(null)}>Cancelar</Button>
        </div>
      </>}
    </ActionGroup>
  </>;
}

export const OpportunityDialog = observer(function OpportunityDialog({ store, orders, isAdmin, thread, saleId, onDismiss, onRefresh }: {
  store: ConversationsStore; orders: Order[]; isAdmin: boolean; thread: Conversation; saleId?: string; onDismiss: (action?: OpportunityChange["action"]) => void;
  onRefresh: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const last = useRef<{ key: string; command: OpportunityCommand } | null>(null);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const sale = thread.opportunities?.find(item => item.id === saleId);
  const [version] = useState(thread.version);
  const stale = thread.version !== version;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(change: OpportunityChange) {
    if (pending.current || stale) return;
    const key = JSON.stringify(change);
    const command = last.current?.key === key ? last.current.command : {
      ...change, expectedVersion: version, opportunityId: sale?.id, operationId: crypto.randomUUID(),
    };
    last.current = { key, command };
    pending.current = true;
    setError("");
    const result = await store.changeOpportunity(thread.id, command);
    pending.current = false;
    if (result.ok) onDismiss(change.action);
    else setError(result.error);
  }

  const taken = new Set(store.conversations.flatMap(conv =>
    conv.opportunities?.filter(other => other.id !== sale?.id && other.orderId).map(other => other.orderId) ?? []));
  const candidates = orders.filter(order => !taken.has(order.id) && phonesMatch(thread.contact.phone, order.customerPhone));
  return <dialog className="op-dialog" aria-labelledby="op-title" ref={dialog}
    onCancel={event => { event.preventDefault(); if (!pending.current) onDismiss(); }}>
    <header>
      <div><p>Oportunidad · {sale ? stageLabel(sale.stage, store.stages) : "Nueva"}</p><h2 id="op-title">{thread.contact.name}</h2></div>
      <button type="button" aria-label="Cerrar seguimiento" onClick={() => onDismiss()} disabled={store.saving}><XMarkIcon className="size-5" /></button>
    </header>
    {(error || stale) && <div role="alert" className="op-warning">
      {stale ? "La conversación cambió. Cierra y revisa los datos antes de continuar." : error}
      <Button size="sm" variant="outline" onClick={() => { onRefresh(); onDismiss(); }}>Actualizar</Button>
    </div>}
    <fieldset disabled={store.saving || stale}>
      {!sale ? <ActionGroup title="Abrir oportunidad">
        <p>Se iniciará un seguimiento comercial para este chat. Las compras anteriores conservarán sus resultados.</p>
        <Button size="sm" onClick={() => void submit({ action: "open" })}>Abrir oportunidad</Button>
      </ActionGroup> : sale.outcome === "open" ?
        <Editor sale={sale} orders={candidates} store={store} run={submit} /> :
        <ActionGroup title={sale.outcome === "won" ? "Ganada" : "Perdida"}>
          {isAdmin && !activeSale(thread) && <>
            <div><Label htmlFor="op-correction">Motivo para corregir el resultado</Label>
              <Input id="op-correction" value={reason} maxLength={400} onChange={event => setReason(event.target.value)} /></div>
            <Button size="sm" variant="outline" disabled={!reason.trim()} onClick={() => void submit({ action: "correct", reason: reason.trim() })}>Reabrir oportunidad</Button>
          </>}
        </ActionGroup>}
    </fieldset>
    {sale && <Timeline store={store} sale={sale} orders={orders} timezone={store.timezone} />}
  </dialog>;
});
