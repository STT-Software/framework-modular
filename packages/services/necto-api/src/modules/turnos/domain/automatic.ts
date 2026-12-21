import { DEFAULT_AUTOMATION, type Queue } from './configuration';
import type { Ticket } from './ticket';
import type { FinishKind } from './ticket.repository';

export interface SessionKey {
  businessId: string;
  operatorId: string;
  queueId: string;
}
export interface AutomaticSession extends SessionKey {
  state: 'active' | 'paused' | 'waiting' | 'stopped';
  ticketId: string | null;
  nextAt: Date | null;
  arrived: boolean;
}
export abstract class AutomaticRepository {
  abstract get(key: SessionKey): Promise<AutomaticSession | null>;
  abstract list(businessId: string, operatorId: string): Promise<AutomaticSession[]>;
  abstract save(session: AutomaticSession): Promise<void>;
  abstract clearQueue(businessId: string, queueId: string): Promise<void>;
  abstract revoke(businessId: string, operatorId: string, allowed: string[]): Promise<void>;
  /** A ticket change and the session that authorizes it commit together. */
  abstract transaction<T>(work: () => Promise<T>): Promise<T>;
}
export const stopped = (key: SessionKey): AutomaticSession => ({
  ...key, state: 'stopped', nextAt: null, ticketId: null, arrived: false,
});
export function serving(session: AutomaticSession, ticket: Ticket): AutomaticSession {
  return { ...session, state: 'active', nextAt: null, ticketId: ticket.id, arrived: session.ticketId === ticket.id && session.arrived };
}
export function idle(session: AutomaticSession, queue: Queue): AutomaticSession {
  return { ...stopped(session), state: (queue.automation ?? DEFAULT_AUTOMATION).callOnArrival ? 'waiting' : 'stopped' };
}
/** A paused or stopped session never restarts just because someone finishes the current ticket. */
export function afterFinish(session: AutomaticSession, queue: Queue, kind: FinishKind, now: Date, hasNext: boolean): AutomaticSession {
  const rules = queue.automation ?? DEFAULT_AUTOMATION;
  if (session.state === 'stopped') return stopped(session);
  if (session.state === 'paused' || kind === 'cancelled' || (kind === 'no-show' && !rules.advanceOnNoShow)) {
    return { ...stopped(session), state: 'paused' };
  }
  if (!hasNext) return idle(session, queue);
  return { ...stopped(session), state: 'active', nextAt: new Date(now.getTime() + rules.delaySeconds * 1000) };
}
export function recallAt(session: AutomaticSession, queue: Queue, current: Ticket): Date | null {
  const rules = queue.automation ?? DEFAULT_AUTOMATION;
  const last = current.lastCalledAt ?? current.calledAt;
  if (session.state !== 'active' || session.arrived || session.ticketId !== current.id ||
    !last || rules.recallSeconds === 0 || current.recallCount >= rules.maxRecalls) return null;
  return new Date(last.getTime() + rules.recallSeconds * 1000);
}
