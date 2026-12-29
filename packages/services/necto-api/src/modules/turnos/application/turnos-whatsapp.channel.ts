import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isWhatsAppTestEnvironment, trackingOrigin } from '../../../platform/config/env.validation';
import { Clock } from '../../../platform/time/clock';
import {
  WhatsAppChannel, WhatsAppNoticeHistory, WhatsAppNoticeSources, type WhatsAppTurnNotice,
} from '../../whatsapp/public';
import { TicketRepository } from '../domain/ticket.repository';
import {
  TrackingChannel, TrackingRepository, type TrackingDelivery, type TrackingKey, type TrackingNoticeStatus,
} from '../domain/tracking';
import { SimulatedWhatsAppChannel } from './simulated-whatsapp.channel';
import { issueTrackingLink } from './tracking-link';
import { toWhatsAppTurnNotice } from './whatsapp-notice';

@Injectable()
export class TurnosWhatsAppChannel extends TrackingChannel implements OnModuleInit, OnModuleDestroy {
  private unregister?: () => void;

  constructor(
    private readonly config: ConfigService,
    private readonly clock: Clock,
    private readonly tickets: TicketRepository,
    private readonly repository: TrackingRepository,
    private readonly simulation: SimulatedWhatsAppChannel,
    private readonly channel: WhatsAppChannel,
    private readonly sources: WhatsAppNoticeSources,
    private readonly history: WhatsAppNoticeHistory,
  ) { super(); }

  onModuleInit() {
    this.unregister = this.sources.register('turnos', notice => this.prepare(notice));
  }

  onModuleDestroy() { this.unregister?.(); }

  private origin(businessId: string) {
    const until = Date.parse(this.config.get<string>('WHATSAPP_TEST_TURNOS_UNTIL') ?? '');
    if (!isWhatsAppTestEnvironment(this.config.get('NODE_ENV'))
      || !businessId || businessId !== this.config.get('WHATSAPP_TEST_BUSINESS_ID')
      || !(this.clock.now().getTime() < until)) return null;
    return trackingOrigin(this.config.get('WHATSAPP_TEST_TRACKING_ORIGIN') || this.config.get('PUBLIC_APP_URL'));
  }

  isLive(businessId: string) { return !!this.origin(businessId); }

  async deliver(delivery: TrackingDelivery) {
    const { businessId, ticketId, kind, at } = delivery;
    if (!this.isLive(businessId) || (kind !== 'created' && kind !== 'called')) {
      return this.simulation.deliver(delivery);
    }
    const request = toWhatsAppTurnNotice(delivery);
    if (!request || !await this.current(request)) return false;
    const result = await this.channel.send(request);
    await this.repository.recordAttempt({ businessId, ticketId }, {
      kind, at, ...(result.status === 'rejected' ? { reason: result.reason } : { requestId: result.requestId }),
    });
    return result.status === 'queued';
  }

  /** A released turn can return to waiting, but neither its creation nor its first call happens again. */
  private async current(notice: WhatsAppTurnNotice) {
    const { businessId, ticketId, code, recipient, occurredAt, deduplicationKey } = notice;
    const ticket = await this.tickets.findById(businessId, ticketId);
    if (!ticket?.whatsappConsent || ticket.id !== ticketId || ticket.businessId !== businessId
      || ticket.code !== code || recipient.kind !== 'phone' || ticket.customer.phone !== recipient.value) return false;
    if (notice.event === 'turn-created') {
      return ticket.status === 'waiting' && ticket.events.length === 1 && deduplicationKey === 'created'
        && ticket.createdAt.getTime() === occurredAt.getTime();
    }
    const firstCall = ticket.events.findIndex(event => event.type === 'called');
    return ticket.status === 'attending' && firstCall >= 0 && deduplicationKey === 'called/' + (firstCall + 1)
      && ticket.calledAt?.getTime() === occurredAt.getTime() && ticket.events[firstCall].at.getTime() === occurredAt.getTime();
  }

  private async prepare(notice: WhatsAppTurnNotice) {
    const origin = this.origin(notice.businessId);
    if (!origin || !await this.current(notice)) return null;
    if (notice.event === 'turn-called') return {};
    const { businessId, ticketId } = notice;
    const { token } = await issueTrackingLink(this.repository, { businessId, ticketId }, this.clock.now());
    return { trackingUrl: origin + '/turnos/seguimiento#' + token };
  }

  async notices(key: TrackingKey): Promise<TrackingNoticeStatus[]> {
    const [attempts, deliveries] = await Promise.all([
      this.repository.attempts(key), this.history.forTurn(key.businessId, key.ticketId),
    ]);
    // A receipt may have arrived before send() returned. The shared outbox remains authoritative.
    const results: TrackingNoticeStatus[] = deliveries.map(({ event, status, at, mode, reason }) => ({
      kind: event === 'turn-created' ? 'created' : 'called', status, at, mode, ...(reason && { reason }),
    }));
    for (const { kind, at, reason, requestId } of attempts) {
      if (deliveries.some(entry => entry.requestId === requestId) || results.some(entry => entry.kind === kind)) continue;
      results.push(reason ? { kind, at, status: 'rejected', reason } : { kind, at, status: 'uncertain' });
    }
    return results.sort((a, b) => b.at.getTime() - a.at.getTime());
  }
}
