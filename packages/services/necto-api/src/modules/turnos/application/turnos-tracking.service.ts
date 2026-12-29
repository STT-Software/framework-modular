import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import type { Queue } from '../domain/configuration';
import { InvalidTicketStateError, TicketNotFoundError } from '../domain/errors';
import { hashLinkToken } from '../domain/private-link';
import { issueTrackingLink } from './tracking-link';
import { isOpen, type Ticket } from '../domain/ticket';
import { TicketRepository } from '../domain/ticket.repository';
import {
  TrackingChannel, TrackingRepository, trackingSnapshot, trackingText, type TrackingNotice, type TrackingSnapshot,
} from '../domain/tracking';
import type { TurnosScope } from './turnos-access.service';
import { TurnosConfigurationStore } from './turnos-configuration.store';
import { TurnosRealtimeHub, type TurnosEvent } from './turnos-realtime.hub';
import { TurnosTicketService } from './turnos-ticket.service';

@Injectable()
export class TurnosTrackingService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(TurnosTrackingService.name);
  private readonly pending = new Map<string, Promise<void>>();
  private unsubscribe?: () => void;

  constructor(
    private readonly service: TurnosTicketService,
    private readonly tickets: TicketRepository,
    private readonly store: TurnosConfigurationStore,
    private readonly directory: BusinessDirectory,
    private readonly repository: TrackingRepository,
    private readonly channel: TrackingChannel,
    private readonly hub: TurnosRealtimeHub,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    this.unsubscribe = this.hub.observeTickets(event => {
      if (!event.queueId) return;
      const key = event.businessId + '/' + event.queueId;
      // A slow channel must not hold up the board or reorder updates within a queue.
      const task = (this.pending.get(key) ?? Promise.resolve())
        .then(() => this.notify(event))
        .catch(() => this.logger.warn('Could not prepare a turn tracking notice'))
        .finally(() => { if (this.pending.get(key) === task) this.pending.delete(key); });
      this.pending.set(key, task);
    });
  }

  async onApplicationShutdown() {
    this.unsubscribe?.();
    await Promise.allSettled(this.pending.values());
  }

  private async snapshot(ticket: Ticket, queue?: Queue) {
    const line = queue && ticket.status === 'waiting'
      ? await this.tickets.trackingLine(ticket.businessId, queue.id, queue.mode) : [];
    return trackingSnapshot(ticket, queue, line, this.clock.now());
  }

  async view(scope: TurnosScope, ticketId: string) {
    const ticket = await this.service.get(scope, ticketId);
    const queue = scope.configuration.queues.find(q => q.id === ticket.queueId);
    const key = { businessId: scope.businessId, ticketId };
    const [snapshot, messages, notices] = await Promise.all([
      this.snapshot(ticket, queue), this.repository.history(key),
      ticket.whatsappConsent ? this.channel.notices(key) : [],
    ]);
    return {
      snapshot, preview: trackingText(snapshot, 'update'), messages, notices,
      simulated: !this.channel.isLive(scope.businessId), whatsappConsent: ticket.whatsappConsent,
    };
  }

  async simulate(scope: TurnosScope, ticketId: string) {
    const ticket = await this.service.get(scope, ticketId);
    const snapshot = await this.snapshot(ticket, scope.configuration.queues.find(q => q.id === ticket.queueId));
    const text = trackingText(snapshot, 'update');
    if (!text) throw new InvalidTicketStateError(ticket.status);
    // The preview button must stay local even after a real provider is registered.
    const recorded = await this.repository.record(
      { businessId: scope.businessId, ticketId }, JSON.stringify(['update', snapshot]),
      { kind: 'update', text, at: this.clock.now() },
    );
    return { simulated: true, recorded };
  }

  async link(scope: TurnosScope, ticketId: string) {
    const ticket = await this.service.get(scope, ticketId);
    if (!isOpen(ticket)) throw new InvalidTicketStateError(ticket.status);
    return issueTrackingLink(this.repository, { businessId: ticket.businessId, ticketId }, this.clock.now());
  }

  async customerView(token: string) {
    if (!/^[\w-]{43}$/.test(token)) throw new TicketNotFoundError();
    const key = await this.repository.resolveLink(hashLinkToken(token), this.clock.now());
    if (!key) throw new TicketNotFoundError();
    const [business, ticket, config] = await Promise.all([
      this.directory.find(key.businessId), this.tickets.findById(key.businessId, key.ticketId), this.store.find(key.businessId),
    ]);
    if (!ticket || business?.status !== 'active' || !business.modules.includes('turnos')) throw new TicketNotFoundError();
    const queue = config?.queues.find(q => q.id === ticket.queueId);
    return { businessName: business.name, snapshot: await this.snapshot(ticket, queue) };
  }

  private deliver(ticket: Ticket, snapshot: TrackingSnapshot, kind: Exclude<TrackingNotice, 'update'>) {
    const text = trackingText(snapshot, kind);
    if (!text) return Promise.resolve(false);
    const deduplicationKey = kind === 'called' || kind === 'recalled' ? kind + '/' + ticket.events.length : kind;
    return this.channel.deliver({
      businessId: ticket.businessId, ticketId: ticket.id, phone: ticket.whatsappConsent ? ticket.customer.phone : null,
      kind, deduplicationKey, snapshot, text,
      at: kind === 'created' ? ticket.createdAt : kind === 'called' && ticket.calledAt ? ticket.calledAt : this.clock.now(),
    });
  }

  private async notify({ businessId, queueId, type, ticket }: TurnosEvent) {
    const queue = (await this.store.find(businessId))?.queues.find(q => q.id === queueId);
    if (!queue) return;
    if (type === 'ticket.created' && ticket) {
      await this.deliver(ticket, await this.snapshot(ticket, queue), 'created');
      return;
    }
    if ((type === 'ticket.called' || type === 'ticket.recalled') && ticket) {
      await this.deliver(ticket, await this.snapshot(ticket, queue), type === 'ticket.called' ? 'called' : 'recalled');
      if (type === 'ticket.recalled') return;
    }
    // Completion and absence do not change waiting positions. The following call does.
    if (!['ticket.moved', 'ticket.called', 'ticket.cancelled', 'ticket.released'].includes(type)) return;
    const line = await this.tickets.trackingLine(businessId, queue.id, queue.mode);
    const waiting = line.filter(row => row.status === 'waiting');
    for (const index of [0, 2]) {
      const row = waiting[index];
      if (!row) continue;
      const target = await this.tickets.findById(businessId, row.id);
      if (target?.status !== 'waiting') continue;
      const snapshot = trackingSnapshot(target, queue, line, this.clock.now());
      await this.deliver(target, snapshot, index === 0 ? 'next' : 'approaching');
    }
  }
}
