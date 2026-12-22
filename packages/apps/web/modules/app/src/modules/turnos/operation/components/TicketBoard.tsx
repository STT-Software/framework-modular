import { useCallback, useState, type ReactNode } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, defaultDropAnimationSideEffects, useDraggable, useDroppable, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type Modifier,
} from "@dnd-kit/core";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import { Badge, Icon } from "@/modules/business-dashboard/public";
import { customerName, waitOf } from "../format";
import type { Ticket } from "../types";
import { boardAction, waitingSlot, type BoardColumn } from "./boardMoves";
import "./ticket-board.css";

interface BoardProps {
  manual: boolean;
  waiting: Ticket[];
  attending: Ticket[];
  completed: Ticket[];
  currentId: string | null;
  urgentMinutes: number;
  search: string;
  busy: boolean;
  onDetail: (id: string) => void;
  onCall: (ticket: Ticket) => void;
  onComplete: (ticket: Ticket) => void;
  onMove: (ticket: Ticket, beforeTicketId: string | null) => void;
}

const columns = {
  waiting: { label: "ESPERANDO", empty: "Nadie esperando" },
  attending: { label: "ATENDIENDO", empty: "Nadie en atención" },
  completed: { label: "LISTOS HOY", empty: "Aún no hay turnos completados" },
};
const columnIds: BoardColumn[] = ["waiting", "attending", "completed"];
const glide = { duration: 0.32, ease: [0.22, 1, 0.36, 1] } as const;
// Let the floating card land from the pointer while Motion shifts its neighbours.
const landing = {
  duration: glide.duration * 1000,
  easing: `cubic-bezier(${glide.ease.join(",")})`,
  sideEffects: defaultDropAnimationSideEffects({ className: { active: "nt-landing" } }),
};
// Keep the preview readable near the edge of a phone without moving the drop point.
const keepInView: Modifier = ({ transform, overlayNodeRect: card, windowRect }) => {
  if (!card || !windowRect) return transform;
  const x = Math.max(8 - card.left, Math.min(transform.x, windowRect.width - card.right - 8));
  return { ...transform, x };
};
const announcements: Announcements = {
  onDragStart: ({ active }) => `Moviendo turno ${active.data.current?.code}.`,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => "Movimiento cancelado.",
};

export function TicketBoard(props: BoardProps) {
  const { manual, waiting, currentId, busy, search, onCall, onComplete, onMove } = props;
  const reduced = useReducedMotion();
  const [active, setActive] = useState<Ticket | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const query = search.trim().toLowerCase();
  const matches = (ticket: Ticket) => `${ticket.code} ${customerName(ticket)}`.toLowerCase().includes(query);
  const order = waiting.map(ticket => ticket.id);
  const reorder = manual && !query && waiting.length > 1;
  const canDrag = (ticket: Ticket) => manual && (
    ticket.status === "waiting" ? reorder || !currentId : ticket.status === "attending" && ticket.id === currentId
  );
  const resolve = (target: string | null) => active && !busy && canDrag(active)
    ? boardAction(active, target, order, currentId, reorder)
    : null;
  const action = resolve(over);

  // Only accept a drop inside the board, even if the floating card overlaps it.
  const collision: CollisionDetection = ({ pointerCoordinates: point, droppableRects }) => {
    if (!point) return [];
    for (const id of columnIds) {
      const rect = droppableRects.get(id);
      if (!rect || point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom) continue;
      if (id === "waiting" && active?.status === "waiting" && reorder) {
        return [{ id: waitingSlot(point, order, active.id, key => droppableRects.get(key)) }];
      }
      return [{ id }];
    }
    return [];
  };

  const reset = () => { setActive(null); setOver(null); };
  function drop(event: DragEndEvent) {
    reset();
    if (!active || !event.over) return;
    const result = resolve(String(event.over.id));
    if (result?.type === "move") onMove(active, result.beforeTicketId);
    if (result?.type === "call") onCall(active);
    if (result?.type === "complete") onComplete(active);
  }
  const hint = query
    ? "Borra la búsqueda para reordenar la espera."
    : "Arrastra las tarjetas para ordenar la espera, atender o completar turnos.";

  return (
    <DndContext
      sensors={sensors}
      accessibility={{ announcements }}
      collisionDetection={collision}
      onDragStart={({ active: item }) => setActive([...waiting, ...props.attending].find(t => t.id === item.id) ?? null)}
      onDragOver={({ over: target }) => setOver(target ? String(target.id) : null)}
      onDragEnd={drop}
      onDragCancel={reset}
    >
      {manual && <p className="nt-board-tip"><Grip />{hint}</p>}
      <LayoutGroup>
        <div className={`nd-kanban nt-board${manual ? " is-manual" : ""}${active ? " is-moving" : ""}`} aria-busy={busy}>
          {columnIds.map(id => {
            const tickets = props[id].filter(matches);
            const destination = id === "attending" && active?.status === "waiting"
              ? currentId ? "Termina primero tu turno en esta fila" : "Suelta aquí para atender"
              : id === "completed" && active?.status === "attending" ? "Suelta aquí para completar" : null;
            return (
              <Column key={id} id={id} count={tickets.length} destination={destination}
                highlight={(over === id && !!action) || (id === "waiting" && action?.type === "move")}
                blocked={id === "attending" && !!currentId && !!destination}>
                {tickets.map((ticket, i) => {
                  const first = ticket.id === order[0];
                  const call = manual && id === "waiting" && !currentId;
                  const complete = id === "attending" && currentId === ticket.id;
                  return (
                    <TicketCard
                      key={ticket.id} ticket={ticket} draggable={canDrag(ticket)} busy={busy} animate={!reduced}
                      urgent={id === "waiting" && waitOf(ticket) >= props.urgentMinutes}
                      insertBefore={action?.type === "move" && action.beforeTicketId === ticket.id}
                      insertAfter={action?.type === "move" && !action.beforeTicketId && i === tickets.length - 1}
                      onDetail={() => props.onDetail(ticket.id)}
                      controls={id === "waiting" && reorder && (
                        <>
                          <button type="button" disabled={busy || first} aria-label={`Subir turno ${ticket.code}`}
                            title="Subir en la fila" onClick={() => onMove(ticket, order[i - 1])}><ChevronUpIcon /></button>
                          <button type="button" disabled={busy || i === order.length - 1} aria-label={`Bajar turno ${ticket.code}`}
                            title="Bajar en la fila" onClick={() => onMove(ticket, order[i + 2] ?? null)}><ChevronDownIcon /></button>
                        </>
                      )}
                    >
                      {call && <button type="button" className="nd-primary" disabled={busy} onClick={() => onCall(ticket)}>Atender</button>}
                      {complete && <button type="button" className="nd-primary" disabled={busy} onClick={() => onComplete(ticket)}>Completar</button>}
                      {id === "attending" && !complete && ticket.attendedBy && <small>Con {ticket.attendedBy.name}</small>}
                    </TicketCard>
                  );
                })}
              </Column>
            );
          })}
        </div>
      </LayoutGroup>
      <DragOverlay dropAnimation={reduced ? null : landing} modifiers={[keepInView]} className="nt-board-overlay">
        {active && (
          <div className="nd-ticket-card" aria-hidden="true">
            <header><strong><Grip />{active.code}</strong></header>
            <p>{customerName(active)}</p>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function Column({ id, count, children, highlight, destination, blocked }: {
  id: BoardColumn; count: number; children: ReactNode; highlight: boolean; destination: string | null; blocked: boolean;
}) {
  const { setNodeRef } = useDroppable({ id });
  const { label, empty } = columns[id];
  return (
    <section ref={setNodeRef} className={`nd-kanban-column${highlight ? " is-target" : ""}`} aria-label={label}>
      <header>{label}<span key={count}>{count}</span></header>
      <div>
        {destination && <div className={`nt-drop-hint${blocked ? " is-blocked" : ""}`}>{destination}</div>}
        {count ? children : !destination && <div className="nd-column-empty">{empty}</div>}
      </div>
    </section>
  );
}

function Grip() {
  return <span className="nt-ticket-grip" aria-hidden="true" />;
}

function TicketCard({ ticket, draggable, busy, animate, urgent, insertBefore, insertAfter, onDetail, controls, children }: {
  busy: boolean; animate: boolean;
  ticket: Ticket; draggable: boolean; urgent: boolean; insertBefore: boolean; insertAfter: boolean;
  onDetail: () => void; controls: ReactNode; children: ReactNode;
}) {
  const { setNodeRef: dragRef, listeners, isDragging } = useDraggable({
    id: ticket.id, disabled: busy || !draggable, data: { code: ticket.code },
  });
  const { setNodeRef: dropRef } = useDroppable({ id: ticket.id, disabled: ticket.status !== "waiting" });
  const ref = useCallback((node: HTMLElement | null) => { dragRef(node); dropRef(node); }, [dragRef, dropRef]);
  const serving = ticket.status === "attending";
  const classes = [
    "nd-ticket-card", serving ? "is-serving" : urgent && "is-urgent", draggable && "is-movable",
    isDragging && "is-lifted", insertBefore && "insert-before", insertAfter && "insert-after",
  ].filter(Boolean).join(" ");
  return (
    <motion.article ref={ref} className={classes}
      layout={animate && "position"}
      layoutId={animate ? ticket.id : undefined}
      initial={animate ? { opacity: 0 } : false}
      animate={{ opacity: isDragging ? 0.35 : 1 }}
      transition={{ layout: glide, opacity: { duration: animate ? 0.16 : 0 } }}
      onMouseDown={event => {
        if (event.button === 0 && !(event.target as Element).closest("button")) listeners?.onMouseDown(event);
      }}
      onTouchStart={event => {
        if (!(event.target as Element).closest("button")) listeners?.onTouchStart(event);
      }}
    >
      <header>
        <strong>{draggable && <Grip />}{ticket.code}</strong>
        <div className="nt-ticket-tools">
          {controls}
          <button type="button" className="nd-icon-button" title="Detalle y seguimiento por WhatsApp" aria-label={`Detalle del turno ${ticket.code}`} onClick={onDetail}>
            <Icon name="more" />
          </button>
        </div>
      </header>
      <p>{customerName(ticket)}</p>
      {urgent && <small><Badge color="orange">{`Espera prioritaria · ${waitOf(ticket)} min`}</Badge></small>}
      <div className="nd-ticket-footer">
        <Badge>{ticket.createdBy.name}</Badge>
        <small>{ticket.status === "completed" ? "Atención finalizada" : `${Math.round(ticket.waitMinutes ?? waitOf(ticket))} min de espera`}</small>
      </div>
      {children}
    </motion.article>
  );
}
