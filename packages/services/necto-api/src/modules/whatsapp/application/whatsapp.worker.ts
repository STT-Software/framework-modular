import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { EventBus } from '../../../platform/events/event-bus';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import { WhatsAppCloudApi, type CloudCredentials, type CloudResult } from '../domain/cloud-api';
import { WhatsAppDeliveryChanged, WhatsAppMessageReceived } from '../domain/events';
import { type IncomingJob, type OutgoingJob, sameLine, WhatsAppConnections, WhatsAppQueue } from '../domain/queue';
import { WhatsAppTestService } from './whatsapp-test.service';

@Injectable()
export class WhatsAppWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsAppWorker.name);
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;

  constructor(
    private readonly queue: WhatsAppQueue,
    private readonly connections: WhatsAppConnections,
    private readonly businesses: BusinessDirectory,
    private readonly tests: WhatsAppTestService,
    private readonly cloud: WhatsAppCloudApi,
    private readonly events: EventBus,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 2000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }

  tick() {
    this.active ??= this.drain()
      .catch(() => this.logger.warn('Could not process the WhatsApp queue'))
      .finally(() => { this.active = undefined; });
    return this.active;
  }

  private async drain() {
    // Bound each batch so inbound bursts cannot starve replies.
    for (let i = 0; i < 25; i++) {
      const job = await this.queue.takeEvent(this.clock.now());
      if (!job) break;
      await this.process(job);
    }
    for (let i = 0; i < 5; i++) {
      const job = await this.queue.takeOutgoing(this.clock.now());
      if (!job) break;
      const result = await this.dispatch(job);
      const saved = await this.queue.finishOutgoing(job, result, this.clock.now());
      if (saved) await this.publish(saved);
    }
  }

  private async process(job: IncomingJob) {
    const { event, businessId } = job;
    const line = await this.connections.find(businessId);
    if (!line || !sameLine(line, job) || event.kind === 'ignored') {
      await this.queue.finishEvent(job, 'ignored', this.clock.now());
      return;
    }
    if (event.kind === 'status') {
      const changed = await this.queue.receipt(line, event);
      await this.queue.finishEvent(job, changed === 'unmatched' ? 'retry' : 'done', this.clock.now());
      if (changed && changed !== 'unmatched') await this.publish(changed);
      return;
    }
    // Persist unassigned text first. A later routing step must resolve the quoted message before assigning a module.
    if (await this.queue.finishEvent(job, 'pending', this.clock.now())) {
      await this.events.publish(new WhatsAppMessageReceived({
        businessId, phoneNumberId: line.phoneNumberId, occurredAt: event.occurredAt, messageId: event.messageId,
        from: event.from, text: event.text, replyToMessageId: event.replyToMessageId, route: { module: 'pending' },
      }));
    }
  }

  private async dispatch(job: OutgoingJob): Promise<CloudResult> {
    let credentials: CloudCredentials | null;
    try {
      const business = await this.businesses.find(job.businessId);
      if (business?.status !== 'active' || (job.module !== 'test' && !business.modules.includes(job.module))) {
        return { status: 'failed', code: 'module-disabled', retryable: false };
      }
      credentials = await this.connections.findCredentials(job.businessId);
      if (!credentials || !await this.tests.stillAllowed(job, credentials)) {
        return { status: 'failed', code: 'stale-event', retryable: false };
      }
    } catch {
      // No provider call has been made. In particular, a decryption error cannot yield a receipt.
      return { status: 'failed', code: 'dispatch-preparation-failed', retryable: false };
    }
    try {
      return await this.cloud.send(credentials, job.message, job._id);
    } catch {
      return { status: 'uncertain', code: 'meta-unconfirmed' };
    }
  }

  private async publish(job: OutgoingJob) {
    const { businessId, phoneNumberId, module, status, messageId } = job;
    if (module === 'test') return;
    const common = { businessId, phoneNumberId, module, requestId: job._id, occurredAt: job.statusAt };
    if (status === 'failed') {
      await this.events.publish(new WhatsAppDeliveryChanged({
        ...common, module, messageId: messageId ?? null, status, code: job.code ?? 'delivery-failed', retryable: false,
      }));
    } else if (messageId && (status === 'accepted' || status === 'sent' || status === 'delivered' || status === 'read')) {
      await this.events.publish(new WhatsAppDeliveryChanged({ ...common, module, status, messageId }));
    }
  }
}
