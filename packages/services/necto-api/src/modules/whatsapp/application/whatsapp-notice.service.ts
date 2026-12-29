import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessModuleAccess } from '../../businesses/public';
import { WhatsAppTemplateDirectory } from '../domain/approved-template';
import type { WhatsAppRejection, WhatsAppSendResult } from '../domain/channel';
import type { CloudCredentials, CloudMessage } from '../domain/cloud-api';
import { windowEndsAt } from '../domain/messaging-rules';
import { type WhatsAppNotice, WhatsAppNoticeSources } from '../domain/notice-sources';
import { type Line, type OutgoingJob, type PendingText, sameLine, WhatsAppConnections, WhatsAppQueue } from '../domain/queue';
import { invalidRequest, requestKey } from '../domain/request';
import { requestRoute } from '../domain/routing';
import { isTurnRequest } from '../domain/turn-service';
import { WhatsAppPolicyService } from './whatsapp-policy.service';

function safeLink(url: string | undefined): url is string {
  if (!url || /\s/.test(url) || !URL.canParse(url)) return false;
  const parsed = new URL(url);
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
}

@Injectable()
export class WhatsAppNoticeService {
  constructor(
    private readonly policy: WhatsAppPolicyService,
    private readonly templates: WhatsAppTemplateDirectory,
    private readonly sources: WhatsAppNoticeSources,
    private readonly connections: WhatsAppConnections,
    private readonly queue: WhatsAppQueue,
    private readonly access: BusinessModuleAccess,
    private readonly clock: Clock,
  ) {}

  private async permission(line: Line, input: WhatsAppNotice, consentAt?: Date): Promise<{ reason: WhatsAppRejection } | { version: string }> {
    const state = await this.policy.status(line, input.recipient);
    const entry = state[input.module];
    if (state.blockedAt || entry?.status === 'revoked') return { reason: 'opted-out' };
    if (!entry || entry.status !== 'granted') return { reason: 'consent-required' };
    // A fresh opt-in cannot resurrect a notice that pre-dates it.
    if (entry.at > input.occurredAt || input.occurredAt > this.clock.now()) return { reason: 'stale-event' };
    // A later form can authorize a new ticket, but cannot undo a withdrawal for an older ticket.
    if (consentAt && entry.at > consentAt && await this.policy.revokedSince(line, input.recipient, input.module, consentAt)) {
      return { reason: 'opted-out' };
    }
    return { version: entry.version };
  }

  /** An open window alone does not connect a customer message to a specific turn. */
  private async serviceContext(line: Line, request: WhatsAppNotice, expectedId?: string): Promise<PendingText | WhatsAppRejection> {
    if (request.module !== 'turnos') return 'stale-event';
    const { recipient, ticketId } = request;
    const latest = await this.queue.latest(line, recipient.value);
    if (!latest) return 'stale-event';
    if (!windowEndsAt(latest.event.occurredAt, this.clock.now())) return 'service-window-closed';
    if (latest.advisorGroup || (latest.menuState && latest.menuState !== 'turnos')
      || (latest.route && (latest.route.module !== 'turnos' || (latest.route.ticketId && latest.route.ticketId !== ticketId)))) {
      return 'stale-event';
    }
    const source = request.event === 'turn-created' && !expectedId
      ? latest : await this.queue.turnRequest(line, recipient.value, ticketId);
    if (!source || (expectedId && source._id !== expectedId) || (source.serviceTurnId && source.serviceTurnId !== ticketId)
      || source.event.replyToMessageId || source.event.buttonId || source.event.occurredAt > request.occurredAt
      || !isTurnRequest(source.event.text)) return 'stale-event';
    return source;
  }

  async enqueue(line: Line, key: string, request: WhatsAppNotice): Promise<WhatsAppSendResult> {
    const permission = await this.permission(line, request);
    if ('reason' in permission) return { status: 'rejected', reason: permission.reason };
    const credentials = await this.connections.findCredentials(request.businessId);
    if (!credentials || !sameLine(credentials, line)) return { status: 'rejected', reason: 'line-mismatch' };
    if (!this.sources.has(request.module)) return { status: 'rejected', reason: 'channel-unavailable' };
    const source = await this.serviceContext(line, request);
    const template = typeof source === 'string' ? await this.templates.approved(credentials, request.event) : null;
    const current = await this.permission(line, request);
    if ('reason' in current) return { status: 'rejected', reason: current.reason };
    if (current.version !== permission.version) return { status: 'rejected', reason: 'stale-event' };
    const base = { ...line, key, module: request.module, route: requestRoute(request) };
    const notice = { request, permissionVersion: permission.version };
    if (typeof source !== 'string') {
      return this.queue.enqueue({
        ...base, notice: { ...notice, serviceSourceId: source._id },
        message: {
          recipient: request.recipient,
          content: { kind: 'text', text: request.code, replyToMessageId: source.event.messageId },
        },
      }, this.clock.now());
    }
    if (!template) return { status: 'rejected', reason: 'template-required' };
    return this.queue.enqueue({
      ...base, notice: { ...notice, templateId: template.id },
      message: {
        recipient: request.recipient,
        content: { kind: 'template', name: template.name, language: template.language, parameters: [request.code] },
      },
    }, this.clock.now());
  }

  /** Prepare a fresh payload in memory. A private tracking URL never enters MongoDB. */
  async prepare(job: OutgoingJob, credentials: CloudCredentials): Promise<CloudMessage | WhatsAppRejection> {
    const { notice, message } = job;
    if (!notice || !sameLine(job, credentials)) return 'stale-event';
    const { request } = notice;
    if (invalidRequest(request) || request.module !== job.module || request.businessId !== job.businessId
      || requestKey(request) !== job.key || request.recipient.kind !== message.recipient.kind
      || request.recipient.value !== message.recipient.value) return 'stale-event';
    const allowed = await this.permission(job, request);
    if ('reason' in allowed) return allowed.reason;
    if (allowed.version !== notice.permissionVersion) return 'stale-event';
    if (notice.serviceSourceId) {
      const source = await this.serviceContext(job, request, notice.serviceSourceId);
      if (typeof source === 'string') return source;
      if (message.content.kind !== 'text' || source.event.messageId !== message.content.replyToMessageId) return 'stale-event';
    } else {
      if (message.content.kind !== 'template') return 'stale-event';
      const template = await this.templates.approved(credentials, request.event);
      if (!template || template.id !== notice.templateId || template.name !== message.content.name
        || template.language !== message.content.language) return 'template-required';
    }
    const prepared = await this.sources.prepare(request);
    if (!prepared) return 'stale-event';
    if (request.event === 'turn-created' && !safeLink(prepared.trackingUrl)) return 'stale-event';
    if (!await this.access.isEnabled(job.businessId, request.module)) return 'module-disabled';
    if (!sameLine(await this.connections.find(job.businessId), job)) return 'line-mismatch';
    const reply = notice.serviceSourceId ? await this.serviceContext(job, request, notice.serviceSourceId) : null;
    const current = await this.permission(job, request, prepared.consentAt);
    if ('reason' in current) return current.reason;
    if (current.version !== notice.permissionVersion) return 'stale-event';
    if (typeof reply === 'string') return reply;
    if (prepared.isCurrent && !await prepared.isCurrent()) return 'stale-event';
    if (reply) {
      const help = 'Si necesitas ayuda, responde «Asesor».';
      const text = request.event === 'turn-created'
        ? `Tu turno ${request.code} quedó registrado. ${help}\n\nConsulta tu posición con este enlace privado:\n${prepared.trackingUrl}`
        : `¡Es tu turno! Acércate al punto de atención con el código ${request.code}. ${help}`;
      return { recipient: request.recipient, content: { kind: 'text', text, replyToMessageId: reply.event.messageId } };
    }
    if (message.content.kind !== 'template') return 'stale-event';
    const parameters = [request.code];
    if (request.event === 'turn-created' && prepared.trackingUrl) parameters.push(prepared.trackingUrl);
    return { recipient: request.recipient, content: { ...message.content, parameters } };
  }
}
