import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Clock } from '../../../platform/time/clock';
import { AutomaticRepository } from '../domain/automatic';
import { AdministratorRequiredError, WorkdayAttendingError, WorkdayChangedError, WorkdayClosedError, WorkdayWaitingError } from '../domain/errors';
import { resolveRange } from '../domain/range';
import { WorkdayRepository, type Closure, type WorkdayState } from '../domain/workday';
import type { TurnosScope } from './turnos-access.service';
import { TurnosRealtimeHub } from './turnos-realtime.hub';

const historyEntry = (item: Closure) => ({
  id: item.id, day: item.day, timezone: item.timezone, at: item.at, by: item.by.name,
  cancelledWaiting: item.cancelledWaiting, carried: item.carried, queues: item.queues,
  reopenedAt: item.reopenedAt, reopenedBy: item.reopenedBy?.name ?? null,
});

@Injectable()
export class TurnosWorkdayService {
  constructor(
    private readonly days: WorkdayRepository,
    private readonly sessions: AutomaticRepository,
    private readonly clock: Clock,
    private readonly hub: TurnosRealtimeHub,
  ) {}

  async status(scope: TurnosScope) {
    const now = this.clock.now();
    const range = resolveRange({}, now, scope.timezone);
    const state = await this.days.state(scope.businessId);
    return { day: range.fromDay, closed: state.closedDay === range.fromDay, nextDayAt: range.to, serverTime: now };
  }

  private async review(scope: TurnosScope, state: WorkdayState, now: Date) {
    const range = resolveRange({}, now, scope.timezone);
    const rows = await this.days.summary(scope.businessId, range.from, range.to);
    const queues = rows.map(row => ({
      ...row, name: scope.configuration.queues.find(q => q.id === row.queueId)?.name ?? row.name,
    }));
    const day = range.fromDay;
    // Bind confirmation to exactly the day and queue counts the administrator reviewed.
    const review = createHash('sha256').update(JSON.stringify([scope.businessId, day, state.revision, queues])).digest('hex');
    return { day, timezone: scope.timezone, closed: state.closedDay === day, review, queues };
  }

  async preview(scope: TurnosScope) {
    if (scope.role !== 'admin') throw new AdministratorRequiredError();
    const state = await this.days.state(scope.businessId);
    const current = await this.review(scope, state, this.clock.now());
    return { ...current, history: (await this.days.recent(scope.businessId)).map(historyEntry) };
  }

  async change(scope: TurnosScope, input: { action: 'close' | 'reopen'; review: string; cancelWaiting: boolean }) {
    if (scope.role !== 'admin') throw new AdministratorRequiredError();
    const { businessId, actor } = scope;
    await this.sessions.transaction(async () => {
      const state = await this.days.lock(businessId);
      const at = this.clock.now();
      const current = await this.review(scope, state, at);
      if (current.review !== input.review) throw new WorkdayChangedError();
      if (input.action === 'reopen') {
        if (!current.closed || !state.closureId) throw new WorkdayChangedError();
        await this.days.reopen(businessId, state.closureId, actor, at);
        return;
      }
      if (current.closed) throw new WorkdayClosedError();
      if (current.queues.some(q => q.attending)) throw new WorkdayAttendingError();
      const waiting = current.queues.reduce((sum, q) => sum + q.waiting, 0);
      if (waiting && !input.cancelWaiting) throw new WorkdayWaitingError();
      if (waiting && await this.days.cancelWaiting(businessId, actor, at) !== waiting) throw new WorkdayChangedError();
      await this.days.close(businessId, {
        id: randomUUID(), day: current.day, timezone: scope.timezone, at, by: actor, cancelledWaiting: waiting,
        carried: current.queues.reduce((sum, q) => sum + q.carried, 0),
        queues: current.queues.map(q => ({ ...q, cancelled: q.cancelled + q.waiting - q.carried, waiting: 0 })),
        reopenedAt: null, reopenedBy: null,
      });
    });
    this.hub.publish({ type: 'workday.updated', businessId, queueId: null, at: this.clock.now() });
    return this.status(scope);
  }
}
