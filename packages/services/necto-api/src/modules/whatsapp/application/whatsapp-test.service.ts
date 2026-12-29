import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isWhatsAppTestEnvironment } from '../../../platform/config/env.validation';
import { DomainError } from '../../../platform/errors/domain-error';
import { Clock } from '../../../platform/time/clock';
import type { WhatsAppContact, WhatsAppRequest, WhatsAppSendResult } from '../domain/channel';
import { menuKey } from '../domain/conversation';
import type { CloudCredentials } from '../domain/cloud-api';
import { windowEndsAt } from '../domain/messaging-rules';
import { isOptOut } from '../domain/welcome-menu';
import { WhatsAppNoticeService } from './whatsapp-notice.service';
import { WhatsAppPolicyService } from './whatsapp-policy.service';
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

/** The pilot allowlist is an extra restriction and never substitutes for consent. */
@Injectable()
export class WhatsAppTestService extends WhatsAppOutbox {
  constructor(
    private readonly config: ConfigService,
    private readonly connections: WhatsAppConnections,
    private readonly queue: WhatsAppQueue,
    private readonly clock: Clock,
    private readonly policy: WhatsAppPolicyService,
    private readonly notices: WhatsAppNoticeService,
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

  private async canReply(entry: PendingText) {
    const { event, menuState } = entry;
    if (entry.serviceTurnId || menuState === 'opted-out' || (!event.buttonId && isOptOut(event.text))) return false;
    const permissions = await this.policy.status(entry, event.from);
    return !permissions.blockedAt && !!windowEndsAt(event.occurredAt, this.clock.now());
  }

  async view(businessId: string) {
    if (!this.enabled(businessId)) return { enabled: false };
    const context = await this.context(businessId);
    const entry = context?.inbound;
    const outgoing = entry ? await this.queue.findOutgoing(entry, entry.menuState ? menuKey(entry._id) : testKey(entry)) : null;
    return {
      enabled: true, ready: !!context,
      lastInbound: entry ? {
        id: entry._id, text: entry.event.text, at: entry.event.occurredAt.toISOString(), canReply: !entry.menuState && await this.canReply(entry),
        ...(entry.menuState && { menuState: entry.menuState }),
      } : null,
      outbound: outgoing ? { status: outgoing.status, at: outgoing.statusAt.toISOString() } : null,
    };
  }

  async reply(businessId: string, id: string) {
    const context = await this.context(businessId);
    const entry = context?.inbound;
    if (!entry || entry.menuState || entry._id !== id || !await this.canReply(entry)) throw new UnavailableTest();
    const result = await this.queue.enqueue({
      ...context.line, module: 'test', key: testKey(entry),
      message: { recipient: entry.event.from, content: { kind: 'text', text: REPLY, replyToMessageId: entry.event.messageId } },
    }, this.clock.now());
    if (result.status === 'rejected') throw new UnavailableTest();
    return this.view(businessId);
  }

  async enqueue(key: string, request: WhatsAppRequest): Promise<WhatsAppSendResult> {
    if (request.event !== 'reply') {
      const pilot = await this.pilotLine(request.businessId);
      if (!pilot || request.recipient.kind !== 'phone' || request.recipient.value !== pilot.phone) {
        return { status: 'rejected', reason: 'channel-unavailable' };
      }
      return this.notices.enqueue(pilot.line, key, request);
    }
    const context = await this.context(request.businessId);
    if (!context) return { status: 'rejected', reason: 'channel-unavailable' };
    if (request.phoneNumberId !== context.line.phoneNumberId) return { status: 'rejected', reason: 'line-mismatch' };
    const { inbound } = context;
    if ((await this.policy.status(context.line, request.recipient)).blockedAt) return { status: 'rejected', reason: 'opted-out' };
    if (!inbound || !this.matches(inbound, request.replyToMessageId, request.recipient)
      || !this.inConversation(inbound, request.conversationId)) {
      return { status: 'rejected', reason: 'stale-event' };
    }
    if (!await this.canReply(inbound)) return { status: 'rejected', reason: 'template-required' };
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

  async prepareNotice(job: OutgoingJob, credentials: CloudCredentials) {
    const pilot = await this.pilotLine(job.businessId);
    if (!pilot || !sameLine(pilot.line, job) || job.message.recipient.kind !== 'phone'
      || job.message.recipient.value !== pilot.phone) return 'channel-unavailable' as const;
    return this.notices.prepare(job, credentials);
  }

  async stillAllowed(job: OutgoingJob, line: Line) {
    if (!sameLine(line, job)) return false;
    const context = await this.context(job.businessId);
    const { content, recipient } = job.message;
    return !!context?.inbound && sameLine(context.line, job) && await this.canReply(context.inbound)
      && content.kind === 'text' && this.matches(context.inbound, content.replyToMessageId, recipient)
      && ((job.module === 'test' && !context.inbound.menuState && job.key === testKey(context.inbound) && content.text === REPLY)
        || (job.module === 'pedidos' && job.route?.module === 'pedidos' && !!job.route.conversationId
          && this.inConversation(context.inbound, job.route.conversationId)));
  }
}
