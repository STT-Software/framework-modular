import type { Queue } from './configuration';
import { InvalidTicketStateError } from './errors';
import type { Ticket } from './ticket';

/** A place in the line, initially the arrival of its first occupant. Two arrivals can share a millisecond. */
export type WaitingPosition = Pick<Ticket, 'createdAt' | 'seq' | 'id'>;
export interface WaitingSlot {
  id: string;
  position: WaitingPosition;
}

export const manualQueueIds = (queues: readonly Queue[]) => queues.filter((queue) => queue.mode === 'manual').map((queue) => queue.id);

/**
 * Rotate the occupants of the affected slots only. A shared display retains the places of all other queues.
 * The caller must read the current line and commit these changes together, retrying concurrent writes.
 */
export function moveInLine(line: readonly WaitingSlot[], ticketId: string, beforeTicketId: string | null): WaitingSlot[] {
  const ids = line.map((slot) => slot.id);
  const from = ids.indexOf(ticketId);
  const before = beforeTicketId === null ? ids.length : ids.indexOf(beforeTicketId);
  if (from < 0 || before < 0) throw new InvalidTicketStateError('no longer waiting');
  const to = before > from ? before - 1 : before;
  if (from === to) return [];
  ids.splice(from, 1);
  ids.splice(to, 0, ticketId);
  return line.flatMap(({ id, position }, index) => id === ids[index] ? [] : [{ id: ids[index], position }]);
}
