import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessModuleAccess } from '../../businesses/public';
import { WhatsAppTemplateDirectory } from '../domain/approved-template';
import type { WhatsAppRejection, WhatsAppSendResult } from '../domain/channel';
import type { CloudCredentials, CloudMessage } from '../domain/cloud-api';
import { type WhatsAppNotice, WhatsAppNoticeSources } from '../domain/notice-sources';
import { type Line, type OutgoingJob, sameLine, WhatsAppConnections, WhatsAppQueue } from '../domain/queue';
import { invalidRequest, requestKey } from '../domain/request';
import { requestRoute } from '../domain/routing';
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

  private async permission(line: Line, input: WhatsAppNotice): Promise<{ reason: WhatsAppRejection } | { version: string }> {
    const state = await this.policy.status(line, input.recipient);
    const entry = state[input.module];
    if (state.blockedAt || entry?.status === 'revoked') return { reason: 'opted-out' };
    if (!entry || entry.status !== 'granted') return { reason: 'consent-required' };
    // A fresh opt-in cannot resurrect a notice that pre-dates it.
    if (entry.at > input.occurredAt || input.occurredAt > this.clock.now()) return { reason: 'stale-event' };
    return { version: entry.version };
  }

  async enqueue(line: Line, key: string, request: WhatsAppNotice): Promise<WhatsAppSendResult> {
    const permission = await this.permission(line, request);
    if ('reason' in permission) return { status: 'rejected', reason: permission.reason };
    const credentials = await this.connections.findCredentials(request.businessId);
    if (!credentials || !sameLine(credentials, line)) return { status: 'rejected', reason: 'line-mismatch' };
    const template = await this.templates.approved(credentials, request.event);
    if (!template) return { status: 'rejected', reason: 'template-required' };
    if (!this.sources.has(request.module)) return { status: 'rejected', reason: 'channel-unavailable' };
    const current = await this.permission(line, request);
    if ('reason' in current) return { status: 'rejected', reason: current.reason };
    if (current.version !== permission.version) return { status: 'rejected', reason: 'stale-event' };
    return this.queue.enqueue({
      ...line, key, module: request.module, route: requestRoute(request),
      notice: { request, permissionVersion: permission.version, templateId: template.id },
      message: {
        recipient: request.recipient,
        content: { kind: 'template', name: template.name, language: template.language, parameters: [request.code] },
      },
    }, this.clock.now());
  }

  /** Prepare a fresh payload in memory. A private tracking URL never enters MongoDB. */
  async prepare(job: OutgoingJob, credentials: CloudCredentials): Promise<CloudMessage | WhatsAppRejection> {
    const { notice, message } = job;
    if (!notice || message.content.kind !== 'template' || !sameLine(job, credentials)) return 'stale-event';
    const { request } = notice;
    if (invalidRequest(request) || request.module !== job.module || request.businessId !== job.businessId
      || requestKey(request) !== job.key || request.recipient.kind !== message.recipient.kind
      || request.recipient.value !== message.recipient.value) return 'stale-event';
    const allowed = await this.permission(job, request);
    if ('reason' in allowed) return allowed.reason;
    if (allowed.version !== notice.permissionVersion) return 'stale-event';
    const template = await this.templates.approved(credentials, request.event);
    if (!template || template.id !== notice.templateId || template.name !== message.content.name
      || template.language !== message.content.language) return 'template-required';
    const prepared = await this.sources.prepare(request);
    if (!prepared) return 'stale-event';
    const parameters = [request.code];
    if (request.event === 'turn-created') {
      if (!safeLink(prepared.trackingUrl)) return 'stale-event';
      parameters.push(prepared.trackingUrl);
    }
    if (!await this.access.isEnabled(job.businessId, request.module)) return 'module-disabled';
    if (!sameLine(await this.connections.find(job.businessId), job)) return 'line-mismatch';
    const current = await this.permission(job, request);
    if ('reason' in current) return current.reason;
    if (current.version !== notice.permissionVersion) return 'stale-event';
    return { recipient: request.recipient, content: { kind: 'template', name: template.name, language: template.language, parameters } };
  }
}
