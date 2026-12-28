import { Inject, Injectable } from '@nestjs/common';
import { DomainError } from '../../../platform/errors/domain-error';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import { sameLine, WhatsAppConnections, WhatsAppQueue } from '../domain/queue';
import { moduleRoute } from '../domain/routing';
import { WhatsAppMenuService } from './whatsapp-menu.service';
import { WhatsAppRouter } from './whatsapp-router';

export const PENDING_DESTINATIONS = ['turnos', 'pedidos'] as const;
export type PendingDestination = typeof PENDING_DESTINATIONS[number];

class BusinessNotFound extends DomainError {
  readonly kind = 'not-found';
  constructor() { super('Business not found'); }
}

class PendingUnavailable extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'whatsapp-pending-unavailable';
  constructor() { super('Refresh the pending WhatsApp messages before assigning'); }
}

@Injectable()
export class WhatsAppPendingService {
  constructor(
    @Inject(BusinessDirectory) private readonly businesses: Pick<BusinessDirectory, 'find'>,
    @Inject(WhatsAppConnections) private readonly connections: Pick<WhatsAppConnections, 'find'>,
    @Inject(WhatsAppQueue) private readonly queue: Pick<WhatsAppQueue, 'listPending' | 'assignPending'>,
    @Inject(WhatsAppRouter) private readonly router: Pick<WhatsAppRouter, 'publish'>,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(WhatsAppMenuService) private readonly menus: Pick<WhatsAppMenuService, 'resolveAdvisor'>,
  ) {}

  private async context(email: string, businessId: string) {
    const business = await this.businesses.find(businessId);
    if (!business || business.id !== businessId || business.status !== 'active'
      || normalizeEmail(business.boss.email) !== normalizeEmail(email)) throw new BusinessNotFound();
    const line = await this.connections.find(businessId);
    return {
      line: line?.businessId === businessId ? line : null,
      modules: PENDING_DESTINATIONS.filter(module => business.modules.includes(module)),
      actorId: business.boss.assignmentId,
    };
  }

  async list(email: string, businessId: string) {
    const { line, modules } = await this.context(email, businessId);
    if (!line) return { connected: false, modules, total: 0, items: [] };
    const { total, items } = await this.queue.listPending(line, 20);
    if (items.some(item => !sameLine(line, item))) throw new PendingUnavailable();
    return {
      connected: true, modules, total,
      items: items.map(({ _id, event, advisorGroup, messageCount }) => ({
        id: _id, at: event.occurredAt.toISOString(), text: event.text,
        senderLabel: event.from.kind === 'phone' ? '•••• ' + event.from.value.slice(-4) : 'WhatsApp',
        quoted: event.replyToMessageId !== null,
        ...(advisorGroup && { advisor: true, messageCount: messageCount ?? 1 }),
      })),
    };
  }

  async assign(email: string, businessId: string, id: string, module: PendingDestination) {
    const { line, modules, actorId } = await this.context(email, businessId);
    if (!line || !modules.includes(module) || !actorId) throw new PendingUnavailable();
    const route = moduleRoute(module);
    const group = await this.menus.resolveAdvisor(line, id, route, actorId, this.clock.now());
    const entries = group ?? [await this.queue.assignPending(line, id, module, actorId, this.clock.now())];
    if (entries.at(-1)?._id !== id || entries.some(entry => !entry || !sameLine(line, entry))) throw new PendingUnavailable();
    for (const entry of entries) if (entry) await this.router.publish(entry, route);
    return { assigned: true } as const;
  }

  async close(email: string, businessId: string, id: string) {
    const { line, actorId } = await this.context(email, businessId);
    if (!line || !actorId) throw new PendingUnavailable();
    const entries = await this.menus.resolveAdvisor(line, id, null, actorId, this.clock.now());
    if (!entries?.length) throw new PendingUnavailable();
    return { closed: true } as const;
  }
}
