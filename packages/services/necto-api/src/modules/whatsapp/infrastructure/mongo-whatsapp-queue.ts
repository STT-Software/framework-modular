import { createHash, randomUUID } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Schema, type Model } from 'mongoose';
import type { CloudResult } from '../domain/cloud-api';
import type { WhatsAppSendResult } from '../domain/channel';
import {
  WhatsAppQueue, type Line, type IncomingJob, type OutgoingJob, type Dispatch, type PendingText, type Receipt,
} from '../domain/queue';
import type { WebhookEvent } from '../domain/webhook';

const LEASE_MS = 60_000;
const scope = ({ businessId, phoneNumberId, wabaId }: Line) => ({ businessId, phoneNumberId, wabaId });
const common = {
  _id: { type: String, required: true },
  businessId: String, phoneNumberId: String, wabaId: String, attempts: Number,
  dueAt: Date, createdAt: Date,
};

export const INBOX = 'WhatsAppInbox';
export const OUTBOX = 'WhatsAppOutbox';
export const InboxSchema = new Schema({
  ...common, state: String, event: Schema.Types.Mixed,
}, { collection: 'whatsapp_inbox', versionKey: false });
InboxSchema.index({ state: 1, dueAt: 1 });
InboxSchema.index({ businessId: 1, phoneNumberId: 1, wabaId: 1, state: 1, 'event.from.value': 1, 'event.occurredAt': -1 });

export const OutboxSchema = new Schema({
  ...common, key: String, module: String, message: Schema.Types.Mixed, status: String, statusAt: Date,
  messageId: String, code: String,
}, { collection: 'whatsapp_outbox', versionKey: false, writeConcern: { w: 'majority' } });
OutboxSchema.index({ businessId: 1, key: 1 }, { unique: true });
OutboxSchema.index({ status: 1, dueAt: 1 });
OutboxSchema.index({ phoneNumberId: 1, messageId: 1 }, { unique: true, partialFilterExpression: { messageId: { $type: 'string' } } });

type InboxRow = IncomingJob & { state: string; dueAt?: Date; createdAt: Date };
type OutboxRow = OutgoingJob & { dueAt?: Date; createdAt: Date };

function duplicate(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 11000;
}

@Injectable()
export class MongoWhatsAppQueue extends WhatsAppQueue implements OnModuleInit {
  constructor(
    @InjectModel(INBOX) private readonly inbox: Model<InboxRow>,
    @InjectModel(OUTBOX) private readonly outbox: Model<OutboxRow>,
  ) { super(); }

  async onModuleInit() {
    await Promise.all([this.inbox.init(), this.outbox.init()]);
  }

  async saveEvent(line: Line | null, event: WebhookEvent, now: Date) {
    const { wabaId, phoneNumberId, messageId, kind } = event;
    const id = createHash('sha256').update(JSON.stringify([
      wabaId, phoneNumberId, messageId, kind, kind === 'status' ? event.status : null,
    ])).digest('hex');
    const process = line && kind !== 'ignored';
    try {
      await this.inbox.updateOne({ _id: id }, { $setOnInsert: {
        businessId: line?.businessId, phoneNumberId, wabaId,
        // Do not retain personal data from unknown lines or attribute it to a future tenant.
        event: process ? event : { kind: 'ignored', occurredAt: event.occurredAt },
        state: process ? 'waiting' : 'ignored', attempts: 0, dueAt: now, createdAt: now,
      } }, { upsert: true, writeConcern: { w: 'majority' } });
    } catch (error) {
      if (!duplicate(error)) throw error;
    }
  }

  async takeEvent(now: Date) {
    return this.inbox.findOneAndUpdate(
      { state: 'waiting', dueAt: { $lte: now } },
      { $inc: { attempts: 1 }, $set: { dueAt: new Date(now.getTime() + LEASE_MS) } },
      { sort: { dueAt: 1 }, returnDocument: 'after' },
    ).lean<IncomingJob | null>();
  }

  async finishEvent(job: IncomingJob, state: 'pending' | 'done' | 'ignored' | 'retry', now: Date) {
    const retry = state === 'retry' && job.attempts < 8;
    const update = retry
      ? { $set: { dueAt: new Date(now.getTime() + 1000 * 2 ** job.attempts) } }
      : { $set: { state: state === 'retry' ? 'unmatched' : state }, $unset: { dueAt: 1 } };
    const result = await this.inbox.updateOne({ _id: job._id, state: 'waiting', attempts: job.attempts }, update);
    return result.modifiedCount === 1;
  }

  async latest(line: Line, phone: string) {
    // A newer text (including STOP) may still be waiting in another worker's batch.
    const latest = await this.inbox.findOne({
      ...scope(line), state: { $in: ['pending', 'waiting'] },
      'event.kind': 'text', 'event.from.kind': 'phone', 'event.from.value': phone,
    }).sort({ 'event.occurredAt': -1, createdAt: -1, _id: -1 }).lean<(PendingText & { state: string }) | null>();
    return latest?.state === 'pending' ? latest : null;
  }

  async enqueue(dispatch: Dispatch, now: Date): Promise<WhatsAppSendResult> {
    const requestId = randomUUID();
    try {
      await this.outbox.create({
        _id: requestId, ...scope(dispatch), key: dispatch.key, message: dispatch.message, module: dispatch.module,
        status: 'queued', attempts: 0, statusAt: now, createdAt: now, dueAt: now,
      });
      return { status: 'queued', requestId };
    } catch (error) {
      if (!duplicate(error)) throw error;
      const prior = await this.findOutgoing(dispatch, dispatch.key);
      return prior ? { status: 'duplicate', requestId: prior._id } : { status: 'rejected', reason: 'line-mismatch' };
    }
  }

  async findOutgoing(line: Line, key: string) {
    return this.outbox.findOne({ ...scope(line), key }).lean<OutgoingJob | null>();
  }

  async takeOutgoing(now: Date) {
    // A crash after dispatch could hide an accepted send. Quarantine it until a receipt arrives.
    await this.outbox.updateMany(
      { status: 'sending', dueAt: { $lte: now } },
      { $set: { status: 'uncertain', statusAt: now, code: 'dispatch-interrupted' }, $unset: { dueAt: 1 } },
    );
    return this.outbox.findOneAndUpdate(
      { status: 'queued', dueAt: { $lte: now } },
      { $set: { status: 'sending', statusAt: now, dueAt: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } },
      { sort: { dueAt: 1 }, returnDocument: 'after' },
    ).lean<OutgoingJob | null>();
  }

  async finishOutgoing(job: OutgoingJob, result: CloudResult, now: Date) {
    const retry = result.status === 'failed' && result.retryable && job.attempts < 3;
    const change = result.status === 'accepted' ? { messageId: result.messageId } : { code: result.code };
    return this.outbox.findOneAndUpdate(
      { _id: job._id, status: 'sending', attempts: job.attempts },
      {
        $set: { status: retry ? 'queued' : result.status, statusAt: now, ...change,
          ...(retry && { dueAt: new Date(now.getTime() + 30_000 * job.attempts) }) },
        $unset: { ...(!retry && { dueAt: 1 }), ...(result.status === 'accepted' && { code: 1 }) },
      },
      { returnDocument: 'after' },
    ).lean<OutgoingJob | null>();
  }

  async receipt(line: Line, event: Receipt) {
    const match = {
      ...scope(line),
      ...(event.requestId
        ? { _id: event.requestId, $or: [{ messageId: event.messageId }, { messageId: { $exists: false } }] }
        : { messageId: event.messageId }),
    };
    // Check identity first. Otherwise acceptance between a missed update and an existence check
    // could cause us to acknowledge an unapplied receipt that arrived without a callback ID.
    if (!await this.outbox.exists(match)) return 'unmatched' as const;
    // A receipt may beat the HTTP response. Never regress a positive delivery or read confirmation.
    const prior: OutgoingJob['status'][] = ['sending', 'uncertain', 'accepted'];
    if (event.status !== 'sent') prior.push('sent');
    if (event.status === 'delivered' || event.status === 'read') prior.push('failed');
    if (event.status === 'read') prior.push('delivered');
    return this.outbox.findOneAndUpdate({
      ...match, status: { $in: prior },
      ...(event.status === 'failed' && { $nor: [{ status: 'sent' as const, statusAt: { $gt: event.occurredAt } }] }),
    }, {
      $set: { status: event.status, statusAt: event.occurredAt, messageId: event.messageId,
        ...(event.status === 'failed' && { code: event.code ? 'meta-' + event.code : 'meta-delivery-failed' }) },
      $unset: { dueAt: 1, ...(event.status !== 'failed' && { code: 1 }) },
    }, { returnDocument: 'after' }).lean<OutgoingJob | null>();
  }
}
