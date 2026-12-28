import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isWhatsAppTestEnvironment } from '../../../platform/config/env.validation';
import { DomainError } from '../../../platform/errors/domain-error';
import { Clock } from '../../../platform/time/clock';
import type { WhatsAppContact, WhatsAppRequest, WhatsAppSendResult } from '../domain/channel';
import { menuKey, WINDOW_MS } from '../domain/conversation';
import { WhatsAppOutbox } from '../domain/request';
import { requestRoute } from '../domain/routing';
import {
  type Line, type OutgoingJob, type PendingText, sameLine, WhatsAppConnections, WhatsAppQueue,
} from '../domain/queue';

const REPLY = 'Recibimos tu mensaje de prueba en Necto.';
const testKey = (entry: PendingText) => 'test/' + entry._id;

class UnavailableTest extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'whatsapp-test-unavailable';
  constructor() { super('Refresh the WhatsApp test before replying'); }
}

/** Only the configured pilot can respond while the shared consent registry is under development. */
@Injectable()
export class WhatsAppTestService extends WhatsAppOutbox {
  constructor(
    private readonly config: ConfigService,
    private readonly connections: WhatsAppConnections,
    private readonly queue: WhatsAppQueue,
    private readonly clock: Clock,
  ) { super(); }

  private enabled(businessId: string) {
    return isWhatsAppTestEnvironment(this.config.get('NODE_ENV')) && !!businessId
      && this.config.get('WHATSAPP_TEST_BUSINESS_ID') === businessId;
  }

  async pilotLine(businessId: string) {
    if (!this.enabled(businessId)) return null;
    const phone = this.config.get<string>('WHATSAPP_TEST_RECIPIENT');
    if (!phone || !['WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_GRAPH_VERSION',
      'NECTO_WHATSAPP_ENCRYPTION_KEY'].every(key => this.config.get(key))) return null;
    const line = await this.connections.find(businessId);
    if (!line || line.wabaId !== this.config.get('WHATSAPP_TEST_WABA_ID')
      || line.phoneNumberId !== this.config.get('WHATSAPP_TEST_PHONE_NUMBER_ID')) return null;
    return { line, phone };
  }

  async permitsMenu(line: Line, contact: WhatsAppContact) {
    if (contact.kind !== 'phone') return false;
    const pilot = await this.pilotLine(line.businessId);
    if (!pilot || !sameLine(pilot.line, line)) return false;
    const others = this.config.get<string>('WHATSAPP_TEST_ADDITIONAL_RECIPIENTS');
    return pilot.phone === contact.value || !!others?.split(',').some(value => value.trim() === contact.value);
  }

  private async context(businessId: string) {
    const pilot = await this.pilotLine(businessId);
    if (!pilot) return null;
    const { line, phone } = pilot;
    const inbound = await this.queue.latest(line, phone);
    return { line, inbound };
  }

  private canReply({ event, menuState }: PendingText) {
    const age = this.clock.now().getTime() - event.occurredAt.getTime();
    return age >= 0 && age < WINDOW_MS && menuState !== 'opted-out' && !/^(stop|baja|salir|cancelar|unsubscribe)$/i.test(event.text.trim());
  }

  async view(businessId: string) {
    if (!this.enabled(businessId)) return { enabled: false };
    const context = await this.context(businessId);
    const entry = context?.inbound;
    const outgoing = entry ? await this.queue.findOutgoing(entry, entry.menuState ? menuKey(entry._id) : testKey(entry)) : null;
    return {
      enabled: true, ready: !!context,
      lastInbound: entry ? {
        id: entry._id, text: entry.event.text, at: entry.event.occurredAt.toISOString(), canReply: !entry.menuState && this.canReply(entry),
        ...(entry.menuState && { menuState: entry.menuState }),
      } : null,
      outbound: outgoing ? { status: outgoing.status, at: outgoing.statusAt.toISOString() } : null,
    };
  }

  async reply(businessId: string, id: string) {
    const context = await this.context(businessId);
    const entry = context?.inbound;
    if (!entry || entry.menuState || entry._id !== id || !this.canReply(entry)) throw new UnavailableTest();
    const result = await this.queue.enqueue({
      ...context.line, module: 'test', key: testKey(entry),
      message: { recipient: entry.event.from, content: { kind: 'text', text: REPLY, replyToMessageId: entry.event.messageId } },
    }, this.clock.now());
    if (result.status === 'rejected') throw new UnavailableTest();
    return this.view(businessId);
  }

  async enqueue(key: string, request: WhatsAppRequest): Promise<WhatsAppSendResult> {
    const context = await this.context(request.businessId);
    if (!context) return { status: 'rejected', reason: 'channel-unavailable' };
    if (request.event !== 'reply') return { status: 'rejected', reason: 'consent-required' };
    if (request.phoneNumberId !== context.line.phoneNumberId) return { status: 'rejected', reason: 'line-mismatch' };
    const { inbound } = context;
    if (!inbound || !this.matches(inbound, request.replyToMessageId, request.recipient)
      || !this.inConversation(inbound, request.conversationId)) {
      return { status: 'rejected', reason: 'stale-event' };
    }
    if (!this.canReply(inbound)) return { status: 'rejected', reason: 'template-required' };
    return this.queue.enqueue({
      ...context.line, key, module: request.module, route: requestRoute(request, inbound.route),
      message: { recipient: inbound.event.from, content: { kind: 'text', text: request.text, replyToMessageId: request.replyToMessageId } },
    }, this.clock.now());
  }

  private matches({ event }: PendingText, id: string, contact: WhatsAppRequest['recipient']) {
    return event.messageId === id && event.from.kind === contact.kind && event.from.value === contact.value;
  }

  private inConversation({ route }: PendingText, id: string) {
    return route?.module === 'pedidos' && (!route.conversationId || route.conversationId === id);
  }

  async stillAllowed(job: OutgoingJob, line: Line) {
    if (!sameLine(line, job)) return false;
    const context = await this.context(job.businessId);
    const { content, recipient } = job.message;
    return !!context?.inbound && sameLine(context.line, job) && this.canReply(context.inbound)
      && content.kind === 'text' && this.matches(context.inbound, content.replyToMessageId, recipient)
      && ((job.module === 'test' && !context.inbound.menuState && job.key === testKey(context.inbound) && content.text === REPLY)
        || (job.module === 'pedidos' && job.route?.module === 'pedidos' && !!job.route.conversationId
          && this.inConversation(context.inbound, job.route.conversationId)));
  }
}
