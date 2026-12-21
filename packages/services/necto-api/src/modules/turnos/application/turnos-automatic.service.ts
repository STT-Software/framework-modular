import { Injectable } from '@nestjs/common';
import { WorkdayRepository } from '../domain/workday';
import { WorkdayClosedError } from '../domain/errors';
import { localDayKey } from '../domain/local-day';
import { Clock } from '../../../platform/time/clock';
import { AutomaticRepository, idle, recallAt, serving, stopped, type AutomaticSession } from '../domain/automatic';
import { DEFAULT_AUTOMATION } from '../domain/configuration';
import { AutoQueueRequiredError, InvalidTicketStateError, OperatorBusyError, QueueNotFoundError, ViewNotAllowedError } from '../domain/errors';
import type { Ticket } from '../domain/ticket';
import { TicketRepository } from '../domain/ticket.repository';
import { canUse, reaches, type TurnosScope } from './turnos-access.service';
import { TurnosRealtimeHub } from './turnos-realtime.hub';
import { TurnosTicketService } from './turnos-ticket.service';

export const AUTOMATIC_ACTIONS = ['start', 'resume', 'now', 'pause', 'stop', 'arrived', 'recall'] as const;
export type AutomaticAction = typeof AUTOMATIC_ACTIONS[number];
type Change = { session: AutomaticSession; called?: Ticket; recalled?: Ticket };

@Injectable()
export class TurnosAutomaticService {
  constructor(
    private readonly sessions: AutomaticRepository,
    private readonly tickets: TicketRepository,
    private readonly service: TurnosTicketService,
    private readonly hub: TurnosRealtimeHub,
    private readonly clock: Clock,
    private readonly days: WorkdayRepository,
  ) {}

  private async ownSessions(scope: TurnosScope) {
    if (!canUse(scope, 'my-turns')) throw new ViewNotAllowedError();
    const allowed = scope.configuration.queues.filter(queue => queue.mode === 'auto' && reaches(scope, queue.id));
    if (!allowed.length) return [];
    const rows = await this.sessions.list(scope.businessId, scope.actor.operatorId);
    return rows.filter(row => allowed.some(queue => queue.id === row.queueId));
  }

  async list(scope: TurnosScope) {
    const own = await this.ownSessions(scope);
    return {
      sessions: own.map(({ queueId, state, nextAt, ticketId, arrived }) => ({ queueId, state, nextAt: nextAt?.toISOString() ?? null, ticketId, arrived })),
      serverTime: this.clock.now().toISOString(),
    };
  }

  async control(scope: TurnosScope, queueId: string, action: AutomaticAction, ticketId?: string) {
    await this.change(scope, queueId, action, ticketId);
    return this.list(scope);
  }

  /** Only an authenticated operation stream drives timers. Recheck the live assignment before any write. */
  async schedule(scope: TurnosScope, authorize: () => Promise<TurnosScope | null>): Promise<number | null> {
    if (!canUse(scope, 'my-turns')) return null;
    const running = (await this.ownSessions(scope)).filter(s => s.state === 'active' || s.state === 'waiting');
    if (!running.length) return null;
    const now = this.clock.now().getTime();
    const current = running.some(s => s.ticketId) ? await this.service.attending(scope) : [];
    let wake: number | null = null;
    for (const session of running) {
      const queue = scope.configuration.queues.find(q => q.id === session.queueId)!;
      const ticket = current.find(t => t.id === session.ticketId);
      const due = ticket ? recallAt(session, queue, ticket) : session.nextAt;
      if (due && due.getTime() > now) {
        wake = Math.min(wake ?? Infinity, due.getTime() - now);
        continue;
      }
      if (ticket && !due) continue;
      if (session.state === 'waiting' && (queue.automation ?? DEFAULT_AUTOMATION).callOnArrival &&
        !(await this.tickets.head(scope.businessId, queue.id))) continue;
      const fresh = await authorize();
      if (!fresh) break;
      if (fresh.actor.operatorId !== scope.actor.operatorId || !canUse(fresh, 'my-turns') || !reaches(fresh, queue.id) ||
        !fresh.configuration.queues.some(q => q.id === queue.id && q.mode === 'auto')) continue;
      await this.change(fresh, queue.id, 'tick');
      wake = 0;
    }
    return wake;
  }

  private async change(scope: TurnosScope, queueId: string, action: AutomaticAction | 'tick', ticketId?: string) {
    if (!canUse(scope, 'my-turns')) throw new ViewNotAllowedError();
    const queue = scope.configuration.queues.find(q => q.id === queueId);
    if (!queue || !reaches(scope, queueId)) throw new QueueNotFoundError();
    if (queue.mode !== 'auto') throw new AutoQueueRequiredError();
    const key = { businessId: scope.businessId, operatorId: scope.actor.operatorId, queueId };
    const result = await this.sessions.transaction(async (): Promise<Change | null> => {
      const old = await this.sessions.get(key) ?? stopped(key);
      const active = old.state === 'active' || old.state === 'waiting';
      const now = this.clock.now();
      if (action === 'tick' && (!active || (old.nextAt && old.nextAt > now))) return null;
      if ((action === 'start' || action === 'resume') && active) return null;
      if (action === 'now' && (!old.nextAt || !active)) return null;
      if (action === 'start' || action === 'resume') {
        const day = await this.days.lock(scope.businessId);
        if (day.closedDay === localDayKey(now, scope.timezone)) throw new WorkdayClosedError();
      }
      const current = await this.service.current(scope, queueId);
      const commit = async (change: Change) => {
        await this.sessions.save(change.session);
        return change;
      };
      if (action === 'pause' || action === 'stop') {
        const base = current ? serving(old, current) : stopped(old);
        return commit({ session: { ...base, state: action === 'pause' ? 'paused' : 'stopped' } });
      }
      if (action === 'arrived' || action === 'recall') {
        if (!current || current.id !== ticketId) throw new InvalidTicketStateError('no longer current');
        const session = { ...old, ticketId: current.id, arrived: action === 'arrived' || old.arrived };
        if (action === 'arrived') return commit({ session });
        if (old.arrived) throw new InvalidTicketStateError('already present');
        const recalled = await this.service.recall(scope, current.id, false, false);
        return commit({ session, recalled });
      }
      if (current) {
        if (action !== 'tick' || old.ticketId !== current.id) return commit({ session: serving(old, current) });
        const due = recallAt(old, queue, current);
        if (!due || due > now) return null;
        const recalled = await this.service.recall(scope, current.id, true, false);
        return commit({ session: old, recalled });
      }
      if (action === 'tick' && old.ticketId) return commit({ session: stopped(old) });
      if (action === 'tick' && old.state === 'waiting' && !(queue.automation ?? DEFAULT_AUTOMATION).callOnArrival) {
        return commit({ session: stopped(old) });
      }
      const taken = await this.tickets.callNext(scope.businessId, queueId, scope.actor, now, action === 'tick', 'auto');
      if (taken.kind === 'operator-busy') throw new OperatorBusyError();
      if (taken.kind === 'called') return commit({ session: serving(old, taken.ticket), called: taken.ticket });
      const empty = idle(old, queue);
      return old.state === empty.state ? null : commit({ session: empty });
    });
    if (!result) return;
    const at = this.clock.now();
    const ticket = result.called ?? result.recalled;
    if (ticket) this.hub.publish({ type: result.called ? 'ticket.called' : 'ticket.recalled', businessId: scope.businessId, queueId, at, ticket });
    this.hub.publish({ type: 'automatic.updated', ...key, at });
  }
}
