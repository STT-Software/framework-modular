import { Injectable } from '@nestjs/common';
import { EventBus } from '../../../platform/events/event-bus';
import { type BusinessAccessView, BusinessDirectory } from '../../businesses/public';
import { WhatsAppMessageReceived, type WhatsAppRoute } from '../domain/events';
import { type Line, type OutgoingJob, type PendingText, WhatsAppQueue } from '../domain/queue';
import { WhatsAppMenuService } from './whatsapp-menu.service';

@Injectable()
export class WhatsAppRouter {
  constructor(
    private readonly queue: WhatsAppQueue,
    private readonly businesses: BusinessDirectory,
    private readonly events: EventBus,
    private readonly menus: WhatsAppMenuService,
  ) {}

  async route(entry: PendingText, now: Date) {
    const business = await this.businesses.find(entry.businessId);
    if (business?.status !== 'active') {
      await this.queue.finishEvent(entry, 'ignored', now);
      return;
    }
    const route = !entry.event.buttonId && entry.event.replyToMessageId ? await this.queue.quotedRoute(entry, entry.event) : null;
    const menu = await this.menus.handle(entry, business, route, now);
    if (menu !== undefined) {
      if (menu?.route) await this.publish(entry, menu.route);
      return;
    }
    if (!route || !business.modules.includes(route.module)) {
      await this.queue.finishEvent(entry, 'pending', now);
      return;
    }
    // Only the winner of the lease may expose the message to consumers.
    if (await this.queue.finishEvent(entry, route, now)) await this.publish(entry, route);
  }

  canDispatchMenu(job: OutgoingJob, line: Line, business: BusinessAccessView) {
    return this.menus.stillAllowed(job, line, business);
  }

  async publish({ businessId, phoneNumberId, event }: PendingText, route: WhatsAppRoute) {
    if (route.module === 'pending') return;
    const { occurredAt, messageId, from, text, replyToMessageId } = event;
    await this.events.publish(new WhatsAppMessageReceived({
      businessId, phoneNumberId, occurredAt, messageId, from, text, replyToMessageId, route,
    }));
  }
}
