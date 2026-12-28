import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import { type Line, WhatsAppConnections, WhatsAppQueue } from '../domain/queue';
import { parseWebhook } from '../domain/webhook';
import { WhatsAppPolicyService } from './whatsapp-policy.service';

@Injectable()
export class WhatsAppInboxService {
  constructor(
    private readonly connections: WhatsAppConnections,
    private readonly queue: WhatsAppQueue,
    private readonly clock: Clock,
    private readonly businesses: BusinessDirectory,
    private readonly policy: WhatsAppPolicyService,
  ) {}

  async receive(payload: unknown): Promise<void> {
    const lines = new Map<string, Line | null>();
    for (const event of parseWebhook(payload)) {
      const key = JSON.stringify([event.wabaId, event.phoneNumberId]);
      if (!lines.has(key)) {
        const line = await this.connections.findByLine(event.wabaId, event.phoneNumberId);
        // A connection can outlive its business. Avoid storing contact data for inactive owners.
        const business = line && await this.businesses.find(line.businessId);
        lines.set(key, business?.status === 'active' ? line : null);
      }
      // Acknowledge only after every write. A partial failure is safe to replay.
      const line = lines.get(key)!;
      await this.queue.saveEvent(line, event, this.clock.now());
      if (line && event.kind === 'text') await this.policy.capture(line, event);
    }
  }
}
