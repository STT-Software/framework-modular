import { Injectable } from '@nestjs/common';
import { AutomaticRepository, afterFinish, idle, serving, stopped } from '../domain/automatic';
import { randomUUID } from 'node:crypto';
import { Clock } from '../../../platform/time/clock';
import { WhatsAppConsent } from '../../whatsapp/public';
import { localDayKey } from '../domain/local-day';
import { LIMITS, TICKET_STATUSES, type OperatorViewId, type QueueStatus, type TicketStatus } from '../domain/catalog';
import { DEFAULT_AUTOMATION, type Queue } from '../domain/configuration';
import {
  AutoQueueRequiredError,
  InvalidTicketStateError,
  ManualQueueRequiredError,
  NotNextInLineError,
  OperatorBusyError,
  QueueEmptyError,
  QueueNotFoundError,
  QueuePausedError,
  RecallLimitReachedError,
  RecallNotDueError,
  TicketAlreadyTakenError,
  TicketNotFoundError,
  TicketNumberingError,
  TurnosInvalidError,
  ViewNotAllowedError,
} from '../domain/errors';
import { Issues } from '../domain/issues';
import { buildQueueBoard, type QueueBoardEntry } from '../domain/metrics';
import { setQueueStatus } from '../domain/operations';
import { validateAnswers } from '../domain/queue-fields';
import { resolveRange, type RangeQuery } from '../domain/range';
import { effectiveOf } from '../domain/rules';
import { assertNoIssues, parseCustomer, ticketCode, type CreateTicketInput, type Ticket, type TicketActor } from '../domain/ticket';
import { TicketRepository, type CallResult, type FinishKind, type TicketFilter, type TicketOrder } from '../domain/ticket.repository';
import { manualQueueIds } from '../domain/waiting-line';
import { reaches, canUse, type TurnosScope } from './turnos-access.service';
import { TurnosConfigurationStore } from './turnos-configuration.store';
import { TurnosRealtimeHub, type TurnosEventType } from './turnos-realtime.hub';
import { TurnosSurveyService } from './turnos-survey.service';
const NUMBERING_ATTEMPTS = 6;
/** What an action on a turn answers: the turn as it is, and whether THIS request changed it (a repeated request answers `applied: false`). */
export interface TicketOutcome {
  ticket: Ticket;
  applied: boolean;
  /** Only an immediate advance returns the next turn here. Delayed calls arrive via SSE. */
  next: Ticket | null;
}
export interface TicketQuery extends RangeQuery {
  queueId?: string;
  statuses?: string[];
  search?: string;
  /** Only the turns this operator called (an operator's own turns; for an administrator, the operator named). */
  mine?: boolean;
  operatorId?: string;
  order?: string;
  page?: number;
  pageSize?: number;
}
const VIEWS_FOR_TURNS: OperatorViewId[] = ['my-turns'];
/**
 * The life of a turn: created at a counter, waiting, called by an operator, and completed, cancelled or marked absent. Who may do each
 * thing comes from the scope (the queues and views the person has), never from the request; every change of state is a single conditional
 * write in the repository, so a repeated or simultaneous request cannot call or complete a turn twice.
 */
@Injectable()
export class TurnosTicketService {
  constructor(
    private readonly tickets: TicketRepository,
    private readonly store: TurnosConfigurationStore,
    private readonly clock: Clock,
    private readonly hub: TurnosRealtimeHub,
    private readonly surveys: TurnosSurveyService,
    private readonly sessions: AutomaticRepository,
    private readonly consent: WhatsAppConsent,
  ) {}
  /** Creates a turn in a queue. The queue must be one of the operator's, active (not paused), and the answers must fit its extra fields. */
  async create(scope: TurnosScope, queueId: string, input: CreateTicketInput): Promise<{ ticket: Ticket; created: boolean }> {
    const operator = this.requireOperator(scope, ['create-turn']);
    const queue = this.requireQueue(scope, queueId);
    if (queue.status === 'paused') throw new QueuePausedError();
    const issues = new Issues();
    const parsed = parseCustomer(input, issues);
    const { whatsappPhone } = parsed;
    const answers = validateAnswers(queue.fields, input.answers, issues);
    assertNoIssues(issues);
    if (parsed.clientRequestId) {
      const existing = await this.tickets.findByRequestId(scope.businessId, parsed.clientRequestId);
      if (existing) return { ticket: this.sameRequest(existing, queue, operator.operatorId, whatsappPhone), created: false };
    }
    const rules = scope.configuration.rules;
    const prefix = effectiveOf(queue, rules).prefix;
    for (let attempt = 0; attempt < NUMBERING_ATTEMPTS; attempt++) {
      const now = this.clock.now();
      const dayKey = localDayKey(now, scope.timezone);
      const { number, seq } = await this.tickets.nextNumber(scope.businessId, rules.dailyReset ? dayKey : 'all', prefix, dayKey);
      // The creation time is read after the number is taken, so the order of arrival follows the order of the numbers.
      const createdAt = this.clock.now();
      if (localDayKey(createdAt, scope.timezone) !== dayKey) continue;
      const code = ticketCode(prefix, number);
      const ticket: Ticket = {
        id: randomUUID(),
        businessId: scope.businessId,
        queueId: queue.id,
        queueName: queue.name,
        dayKey,
        prefix,
        number,
        code,
        seq,
        status: 'waiting',
        customer: parsed.customer,
        whatsappConsent: whatsappPhone !== null,
        answers,
        note: parsed.note,
        createdAt,
        createdBy: operator,
        attendedBy: null,
        calledAt: null,
        lastCalledAt: null,
        recallCount: 0,
        finishedAt: null,
        cancelReason: null,
        events: [{ type: 'created', at: createdAt, by: operator }],
        clientRequestId: parsed.clientRequestId,
      };
      const result = await this.tickets.insert(ticket, whatsappPhone ? () => this.consent.record({
        businessId: ticket.businessId, recipient: { kind: 'phone', value: whatsappPhone },
        purpose: 'turnos', decision: 'granted', reference: ticket.id,
      }, createdAt) : undefined);
      if (result.kind === 'inserted') {
        this.emit('ticket.created', result.ticket);
        return { ticket: result.ticket, created: true };
      }
      if (result.kind === 'duplicate-request') return { ticket: this.sameRequest(result.ticket, queue, operator.operatorId, whatsappPhone), created: false };
      // That code already exists for the day (the numbering changed mode, for example): take the next number.
    }
    throw new TicketNumberingError();
  }
  async get(scope: TurnosScope, ticketId: string): Promise<Ticket> {
    this.requireTurnsView(scope);
    return this.requireTicket(scope, ticketId);
  }
  async list(scope: TurnosScope, query: TicketQuery): Promise<{ items: Ticket[]; total: number; page: number; pageSize: number }> {
    this.requireTurnsView(scope);
    const filter = this.filterOf(scope, query);
    const order: TicketOrder = query.order === 'arrival' ? 'arrival' : 'newest';
    if (query.order !== undefined && query.order !== 'arrival' && query.order !== 'newest') {
      throw new TurnosInvalidError('invalid-filter', { order: ['order must be arrival or newest'] });
    }
    const pageSize = this.pageSize(query.pageSize);
    const page = this.pageNumber(query.page);
    const { items, total } = await this.tickets.list(scope.businessId, filter, order, { page, pageSize }, manualQueueIds(scope.configuration.queues));
    return { items, total, page, pageSize };
  }
  /** Every turn matching a filter, for a report (an administrator, or an operator with the turns view, only of their queues). */
  async forReport(scope: TurnosScope, query: TicketQuery): Promise<{ items: Ticket[]; truncated: boolean }> {
    const filter = this.filterOf(scope, { ...query, ...(query.from || query.to || query.preset ? {} : { preset: 'today' }) });
    const items = await this.tickets.findForReport(scope.businessId, filter, LIMITS.reportRows + 1);
    return { items: items.slice(0, LIMITS.reportRows), truncated: items.length > LIMITS.reportRows };
  }
  async move(scope: TurnosScope, ticketId: string, beforeTicketId: string | null): Promise<{ moved: boolean }> {
    this.requireTurnsView(scope);
    const ticket = await this.requireTicket(scope, ticketId);
    const queue = this.requireQueue(scope, ticket.queueId);
    if (queue.mode !== 'manual') throw new ManualQueueRequiredError();
    if (ticket.status !== 'waiting') throw new InvalidTicketStateError(ticket.status);
    if (beforeTicketId !== null) {
      const target = await this.requireTicket(scope, beforeTicketId);
      if (target.queueId !== ticket.queueId) throw new TicketNotFoundError();
      if (target.status !== 'waiting') throw new InvalidTicketStateError(target.status);
    }
    const moved = await this.tickets.move(scope.businessId, queue.id, ticketId, beforeTicketId);
    if (moved) this.hub.publish({ type: 'ticket.moved', businessId: scope.businessId, at: this.clock.now(), queueId: queue.id });
    return { moved };
  }
  /** Calls a waiting turn. In a manual queue any waiting turn may be called; in an automatic one only the next in order of arrival. */
  async call(scope: TurnosScope, ticketId: string): Promise<TicketOutcome> {
    const operator = this.requireOperator(scope, VIEWS_FOR_TURNS);
    const ticket = await this.requireTicket(scope, ticketId);
    const queue = this.requireQueue(scope, ticket.queueId);
    const known = this.knownState(ticket, operator, 'attending');
    if (known) return known;
    if (ticket.status !== 'waiting') throw new InvalidTicketStateError(ticket.status);
    if (queue.mode === 'auto') {
      const head = await this.tickets.head(scope.businessId, queue.id);
      if (!head || head.id !== ticketId) {
        // A simultaneous call can move the queue between the ticket read and the head check.
        const current = await this.requireTicket(scope, ticketId);
        const repeated = this.knownState(current, operator, 'attending');
        if (repeated) return repeated;
        if (current.status !== 'waiting') throw new InvalidTicketStateError(current.status);
        throw new NotNextInLineError();
      }
    }
    const result = await this.tickets.call(scope.businessId, ticketId, operator, scope.queueIds, this.clock.now(), false);
    return this.afterCall(scope, result, ticketId, operator);
  }
  /** Calls the first turn in the queue, respecting manual moves. */
  async callNext(scope: TurnosScope, queueId: string): Promise<TicketOutcome> {
    const operator = this.requireOperator(scope, VIEWS_FOR_TURNS);
    const queue = this.requireQueue(scope, queueId);
    const result = await this.tickets.callNext(scope.businessId, queueId, operator, this.clock.now(), false, queue.mode);
    return this.afterCall(scope, result, null, operator);
  }
  /** The scheduler can defer notification until its transaction commits. */
  async recall(scope: TurnosScope, ticketId: string, automatic = false, notify = true): Promise<Ticket> {
    const operator = this.requireOperator(scope, VIEWS_FOR_TURNS);
    const ticket = await this.requireTicket(scope, ticketId);
    const queue = this.requireQueue(scope, ticket.queueId);
    if (queue.mode !== 'auto') throw new AutoQueueRequiredError();
    const { maxRecalls, recallSeconds } = queue.automation ?? DEFAULT_AUTOMATION;
    const check = (turn: Ticket) => {
      if (turn.status !== 'attending' || !turn.lastCalledAt) throw new InvalidTicketStateError(turn.status);
      if (turn.attendedBy?.operatorId !== operator.operatorId) throw new TicketAlreadyTakenError();
      if (turn.recallCount >= maxRecalls) throw new RecallLimitReachedError();
      return turn.lastCalledAt;
    };
    const lastCalledAt = check(ticket);
    const at = this.clock.now();
    if (automatic && (recallSeconds <= 0 || at.getTime() - lastCalledAt.getTime() < recallSeconds * 1000)) {
      throw new RecallNotDueError();
    }
    const updated = await this.tickets.recall(ticket, operator, at, automatic);
    if (!updated) {
      // An overlapping request ended, released or recalled this turn. Never retry against a newer call.
      check(await this.requireTicket(scope, ticketId));
      throw new RecallNotDueError();
    }
    if (notify) this.emit('ticket.recalled', updated);
    return updated;
  }
  async complete(scope: TurnosScope, ticketId: string): Promise<TicketOutcome> {
    return this.finish(scope, ticketId, 'completed', null);
  }
  async cancel(scope: TurnosScope, ticketId: string, reason: string | null): Promise<TicketOutcome> {
    if (reason !== null && (typeof reason !== 'string' || reason.trim().length > LIMITS.answerText)) {
      throw new TurnosInvalidError('invalid-ticket', { reason: [`reason must be text of at most ${LIMITS.answerText} characters`] });
    }
    return this.finish(scope, ticketId, 'cancelled', reason?.trim() || null);
  }
  async noShow(scope: TurnosScope, ticketId: string): Promise<TicketOutcome> {
    return this.finish(scope, ticketId, 'no-show', null);
  }
  /** The caller's active turns, one per permitted queue, starting with the latest call. */
  async attending(scope: TurnosScope, queueId?: string): Promise<Ticket[]> {
    const operator = this.requireOperator(scope, VIEWS_FOR_TURNS.concat(['home']));
    const queueIds = queueId === undefined ? scope.queueIds : [this.requireQueue(scope, queueId).id];
    return this.tickets.attendingOf(scope.businessId, operator.operatorId, queueIds);
  }
  async current(scope: TurnosScope, queueId?: string): Promise<Ticket | null> {
    const [current] = await this.attending(scope, queueId);
    return current ?? null;
  }
  /** The state of each queue the person may see, right now. */
  async board(scope: TurnosScope): Promise<QueueBoardEntry[]> {
    const queues = scope.configuration.queues.filter((queue) => reaches(scope, queue.id));
    const [counts, arrivals] = await Promise.all([this.tickets.openCounts(scope.businessId, scope.queueIds), this.tickets.waitingArrivals(scope.businessId, scope.queueIds)]);
    return buildQueueBoard(queues, scope.configuration.rules, counts, arrivals, this.clock.now());
  }
  /** Pauses or resumes a queue. Repeating it changes nothing. An administrator may do it with any queue; an operator, with the queues view, with theirs. */
  async setQueueStatus(scope: TurnosScope, queueId: string, status: QueueStatus): Promise<Queue> {
    if (scope.role === 'operator' && !canUse(scope, 'queues')) throw new ViewNotAllowedError();
    this.requireQueue(scope, queueId);
    let changed = false;
    const config = await this.store.update(scope.businessId, (current, now) => {
      const next = setQueueStatus(current, queueId, status, now);
      changed = next !== current;
      return next;
    });
    const queue = config.queues.find((candidate) => candidate.id === queueId);
    if (!queue) throw new QueueNotFoundError();
    if (changed) this.hub.publish({ type: status === 'paused' ? 'queue.paused' : 'queue.resumed', businessId: scope.businessId, at: this.clock.now(), queueId });
    return queue;
  }
  /** Return only turns whose queues the operator can no longer attend, preserving each position. */
  async releaseIfUnauthorized(businessId: string, operatorId: string): Promise<Ticket[]> {
    const attending = await this.tickets.attendingOf(businessId, operatorId, null);
    const config = await this.store.find(businessId);
    const operator = config?.operators.find((candidate) => candidate.id === operatorId);
    const allowed = config && operator?.status === 'active' && operator.views.includes('my-turns')
      ? config.queues.filter((queue) => operator.queueIds.includes(queue.id)).map((queue) => queue.id)
      : [];
    await this.sessions.revoke(businessId, operatorId, allowed);
    const revoked = attending.filter((ticket) => !allowed.includes(ticket.queueId));
    const at = this.clock.now();
    const released = await Promise.all(revoked.map(async (ticket) => {
      const changed = await this.tickets.releaseOf(businessId, operatorId, ticket.id, at);
      if (changed) this.emit('ticket.released', changed);
      return changed;
    }));
    return released.filter((ticket) => ticket !== null);
  }
  /** A manual call already in progress must not enable automatic advance on a mode change. */
  async retainManualCalls(businessId: string, queueId: string) {
    for (const ticket of await this.tickets.attendingNow(businessId, [queueId])) {
      if (!ticket.attendedBy) continue;
      const key = { businessId, operatorId: ticket.attendedBy.operatorId, queueId };
      await this.sessions.transaction(async () => {
        if (!await this.sessions.get(key)) await this.sessions.save({ ...stopped(key), ticketId: ticket.id });
      });
    }
  }
  clearAutomation(businessId: string, queueId: string) {
    return this.sessions.clearQueue(businessId, queueId);
  }
  /** How many turns are still open in a queue (the administrator cannot delete a queue that has some). */
  countOpen(businessId: string, queueId: string): Promise<number> {
    return this.tickets.countOpen(businessId, queueId);
  }
  private async finish(scope: TurnosScope, ticketId: string, kind: FinishKind, reason: string | null): Promise<TicketOutcome> {
    const operator = this.requireOperator(scope, VIEWS_FOR_TURNS);
    const existing = await this.requireTicket(scope, ticketId);
    const queue = this.requireQueue(scope, existing.queueId);
    const key = { businessId: scope.businessId, operatorId: operator.operatorId, queueId: queue.id };
    const finish = async () => {
      const at = this.clock.now();
      const changed = await this.tickets.finish(scope.businessId, ticketId, kind, operator, scope.queueIds, at, reason);
      if (!changed || queue.mode !== 'auto' || !changed.attendedBy) return { changed, next: null, managed: false };
      const session = await this.sessions.get(key);
      let next: Ticket | null = null;
      if (session) {
        const waiting = await this.tickets.head(scope.businessId, queue.id);
        let planned = afterFinish(session, queue, kind, at, !!waiting);
        if (planned.nextAt && planned.nextAt <= at) {
          const call = await this.tickets.callNext(scope.businessId, queue.id, operator, at, true, 'auto');
          next = call.kind === 'called' ? call.ticket : null;
          planned = next ? serving(planned, next) : idle(planned, queue);
        }
        await this.sessions.save(planned);
      } else if (kind === 'completed') {
        // Older clients use call-next without starting an automatic session.
        const call = await this.tickets.callNext(scope.businessId, queue.id, operator, at, true, 'auto');
        if (call.kind === 'called') next = call.ticket;
      }
      return { changed, next, managed: !!session };
    };
    const { changed, next, managed } = queue.mode === 'auto' ? await this.sessions.transaction(finish) : await finish();
    if (!changed) {
      const now = await this.requireTicket(scope, ticketId);
      if (now.status === kind) return { ticket: now, applied: false, next: null };
      if (now.status === 'attending' && now.attendedBy?.operatorId !== operator.operatorId) throw new TicketAlreadyTakenError();
      throw new InvalidTicketStateError(now.status);
    }
    this.emit(kind === 'completed' ? 'ticket.completed' : kind === 'cancelled' ? 'ticket.cancelled' : 'ticket.no-show', changed);
    if (kind === 'completed') void this.surveys.invite(changed, scope.configuration).catch(() => undefined);
    if (next) this.emit('ticket.called', next);
    if (managed) this.hub.publish({ type: 'automatic.updated', ...key, at: this.clock.now() });
    return { ticket: changed, applied: true, next };
  }
  private async afterCall(scope: TurnosScope, result: CallResult, ticketId: string | null, operator: TicketActor): Promise<TicketOutcome> {
    if (result.kind === 'called') {
      this.emit('ticket.called', result.ticket);
      return { ticket: result.ticket, applied: true, next: null };
    }
    if (result.kind === 'operator-busy') throw new OperatorBusyError();
    if (result.kind === 'empty') throw new QueueEmptyError();
    // Not waiting any more: somebody else (or this very operator, in a repeated request) was first.
    const now = ticketId ? await this.tickets.findById(scope.businessId, ticketId) : null;
    if (now && reaches(scope, now.queueId)) {
      const known = this.knownState(now, operator, 'attending');
      if (known) return known;
      throw new InvalidTicketStateError(now.status);
    }
    throw new TicketNotFoundError();
  }
  /** A repeated request finds the turn already in the state it asked for: answer it as done before. Another operator's turn is a conflict. */
  private knownState(ticket: Ticket, operator: TicketActor, wanted: TicketStatus): TicketOutcome | null {
    if (ticket.status !== wanted) return null;
    if (ticket.attendedBy?.operatorId === operator.operatorId) return { ticket, applied: false, next: null };
    throw new TicketAlreadyTakenError();
  }
  private sameRequest(existing: Ticket, queue: Queue, operatorId: string, whatsappPhone: string | null): Ticket {
    const originalPhone = existing.whatsappConsent ? existing.customer.phone : null;
    if (existing.queueId !== queue.id || existing.createdBy.operatorId !== operatorId || originalPhone !== whatsappPhone) {
      throw new TurnosInvalidError('invalid-ticket', { clientRequestId: ['clientRequestId was already used for another turn'] });
    }
    return existing;
  }
  private requireOperator(scope: TurnosScope, views: OperatorViewId[]): TicketActor {
    if (!canUse(scope, ...views)) throw new ViewNotAllowedError();
    return { ...scope.actor };
  }
  private requireTurnsView(scope: TurnosScope): void {
    if (scope.role === 'operator' && !canUse(scope, 'my-turns')) throw new ViewNotAllowedError();
  }
  private requireQueue(scope: TurnosScope, queueId: string): Queue {
    const queue = scope.configuration.queues.find((candidate) => candidate.id === queueId);
    if (!queue || !reaches(scope, queueId)) throw new QueueNotFoundError();
    return queue;
  }
  private async requireTicket(scope: TurnosScope, ticketId: string): Promise<Ticket> {
    const ticket = typeof ticketId === 'string' && ticketId.length <= 64 ? await this.tickets.findById(scope.businessId, ticketId) : null;
    // A turn of a queue the person cannot reach answers exactly like one that does not exist.
    if (!ticket || !reaches(scope, ticket.queueId)) throw new TicketNotFoundError();
    return ticket;
  }
  private filterOf(scope: TurnosScope, query: TicketQuery): TicketFilter {
    const issues = new Issues();
    const statuses = (query.statuses ?? []).filter((status) => status !== '');
    for (const status of statuses) {
      if (!TICKET_STATUSES.some((known) => known === status)) issues.add('status', `status must be one of: ${TICKET_STATUSES.join(', ')}`);
    }
    if (query.search !== undefined && query.search.length > 80) issues.add('search', 'search must be at most 80 characters long');
    if (query.queueId !== undefined && query.queueId !== '' && !reaches(scope, query.queueId)) {
      // A queue outside the scope has no turns for this person.
      issues.add('queueId', 'queueId must be one of your queues');
    }
    if (issues.any) throw new TurnosInvalidError('invalid-filter', issues.fields);
    const filter: TicketFilter = { queueIds: scope.queueIds };
    if (query.queueId) filter.queueId = query.queueId;
    if (statuses.length > 0) filter.statuses = statuses as TicketStatus[];
    if (query.search?.trim()) filter.search = query.search.trim();
    if (query.from !== undefined || query.to !== undefined || query.preset !== undefined) {
      const range = resolveRange(query, this.clock.now(), scope.timezone);
      filter.from = range.from;
      filter.to = range.to;
    }
    if (query.mine) filter.attendedBy = scope.actor.operatorId;
    else if (scope.role === 'admin' && query.operatorId) filter.attendedBy = query.operatorId;
    return filter;
  }
  private pageSize(raw: number | undefined): number {
    if (raw === undefined) return LIMITS.pageSize.default;
    if (!Number.isInteger(raw) || raw < 1 || raw > LIMITS.pageSize.max) throw new TurnosInvalidError('invalid-filter', { pageSize: [`pageSize must be a whole number between 1 and ${LIMITS.pageSize.max}`] });
    return raw;
  }
  private pageNumber(raw: number | undefined): number {
    if (raw === undefined) return 1;
    if (!Number.isInteger(raw) || raw < 1 || raw > 100_000) throw new TurnosInvalidError('invalid-filter', { page: ['page must be a whole number from 1'] });
    return raw;
  }
  private emit(type: TurnosEventType, ticket: Ticket): void {
    this.hub.publish({ type, businessId: ticket.businessId, at: this.clock.now(), queueId: ticket.queueId, ticket });
  }
}
