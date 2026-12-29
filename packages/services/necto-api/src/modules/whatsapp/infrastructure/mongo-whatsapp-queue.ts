import { createHash, randomUUID } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Schema, type Model } from 'mongoose';
import { inMongoTransaction } from '../../../platform/database/mongo-transaction';
import type { CloudResult } from '../domain/cloud-api';
import type { WhatsAppContact, WhatsAppSendResult } from '../domain/channel';
import type { AssignedRoute } from '../domain/events';
import { publicNoticeReasons, type WhatsAppNoticeHistory, type WhatsAppTurnDelivery } from '../domain/notice-history';
import { moduleRoute, storedRoute } from '../domain/routing';
import {
  WhatsAppQueue, type Line, type IncomingJob, type OutgoingJob, type Dispatch, type PendingText, type Receipt,
  type EventOutcome, type InboundText,
} from '../domain/queue';
import type { WebhookEvent } from '../domain/webhook';
import { isOptOut, type MenuState } from '../domain/welcome-menu';

const LEASE_MS = 60_000;
const scope = ({ businessId, phoneNumberId, wabaId }: Line) => ({ businessId, phoneNumberId, wabaId });
const eventKey = (wabaId: string, phoneNumberId: string, messageId: string, kind: WebhookEvent['kind'], status?: string) =>
  createHash('sha256').update(JSON.stringify([wabaId, phoneNumberId, messageId, kind, status ?? null])).digest('hex');
const common = {
  _id: { type: String, required: true },
  businessId: String, phoneNumberId: String, wabaId: String, attempts: Number,
  dueAt: Date, createdAt: Date,
};

export const INBOX = 'WhatsAppInbox';
export const OUTBOX = 'WhatsAppOutbox';
export const InboxSchema = new Schema({
  ...common, state: String, event: Schema.Types.Mixed, optOut: Boolean, serviceTurnId: String,
  route: Schema.Types.Mixed, assignedAt: Date, assignedBy: String, menuState: String, advisorGroup: String,
}, { collection: 'whatsapp_inbox', versionKey: false });
InboxSchema.index({ state: 1, dueAt: 1 });
InboxSchema.index({ 'event.requestId': 1 }, { partialFilterExpression: { state: 'waiting', 'event.kind': 'status' } });
InboxSchema.index({ businessId: 1, serviceTurnId: 1 }, { unique: true, partialFilterExpression: { serviceTurnId: { $type: 'string' } } });
InboxSchema.index({ businessId: 1, phoneNumberId: 1, wabaId: 1, state: 1, 'event.from.value': 1, 'event.occurredAt': -1 });
InboxSchema.index({ businessId: 1, phoneNumberId: 1, wabaId: 1, state: 1, 'event.occurredAt': 1, _id: 1 });
InboxSchema.index({ advisorGroup: 1, state: 1 }, { sparse: true });
InboxSchema.index({ businessId: 1, 'event.from.value': 1 }, { partialFilterExpression: { optOut: true, state: 'waiting' } });

export const OutboxSchema = new Schema({
  ...common, key: String, module: String, message: Schema.Types.Mixed, notice: Schema.Types.Mixed, status: String, statusAt: Date,
  messageId: String, code: String, dispatchAttempts: Number, route: Schema.Types.Mixed, menuVersion: String, menuModules: String,
}, { collection: 'whatsapp_outbox', versionKey: false, writeConcern: { w: 'majority' } });
OutboxSchema.index({ businessId: 1, key: 1 }, { unique: true });
OutboxSchema.index({ businessId: 1, 'notice.request.ticketId': 1 }, { partialFilterExpression: { module: 'turnos' } });
OutboxSchema.index({ status: 1, dueAt: 1 });
OutboxSchema.index({ phoneNumberId: 1, messageId: 1 }, { unique: true, partialFilterExpression: { messageId: { $type: 'string' } } });

export type InboxRow = IncomingJob & {
  state: string; dueAt?: Date; createdAt: Date; route?: AssignedRoute; assignedAt?: Date; assignedBy?: string;
  menuState?: MenuState; advisorGroup?: string; optOut?: boolean; serviceTurnId?: string;
};
export type OutboxRow = OutgoingJob & { dueAt?: Date; createdAt: Date; dispatchAttempts?: number };

function duplicate(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 11000;
}

@Injectable()
export class MongoWhatsAppQueue extends WhatsAppQueue implements OnModuleInit, WhatsAppNoticeHistory {
  constructor(
    @InjectModel(INBOX) private readonly inbox: Model<InboxRow>,
    @InjectModel(OUTBOX) private readonly outbox: Model<OutboxRow>,
  ) { super(); }

  async onModuleInit() {
    await Promise.all([this.inbox.init(), this.outbox.init()]);
  }

  async saveEvent(line: Line | null, event: WebhookEvent, now: Date) {
    const { wabaId, phoneNumberId, messageId, kind } = event;
    const id = eventKey(wabaId, phoneNumberId, messageId, kind, kind === 'status' ? event.status : undefined);
    const process = line && kind !== 'ignored';
    try {
      await this.inbox.updateOne({ _id: id }, { $setOnInsert: {
        businessId: line?.businessId, phoneNumberId, wabaId,
        // Do not retain personal data from unknown lines or attribute it to a future tenant.
        event: process ? event : { kind: 'ignored', occurredAt: event.occurredAt },
        ...(process && event.kind === 'text' && !event.buttonId && isOptOut(event.text) && { optOut: true }),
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

  async finishEvent(job: IncomingJob, outcome: EventOutcome, now: Date) {
    const done = typeof outcome === 'object'
      ? { state: 'assigned', route: outcome, assignedAt: now }
      : { state: outcome === 'retry' ? 'unmatched' : outcome };
    const update = outcome === 'retry' && job.attempts < 8
      ? { $set: { dueAt: new Date(now.getTime() + 1000 * 2 ** job.attempts) } }
      : { $set: done, $unset: { dueAt: 1 } };
    const result = await this.inbox.updateOne(
      { _id: job._id, state: 'waiting', attempts: job.attempts }, update, { writeConcern: { w: 'majority' } },
    );
    return result.modifiedCount === 1;
  }

  async quotedRoute(line: Line, { replyToMessageId: id, from, messageId }: InboundText) {
    if (!id || id === messageId) return null;
    const [outgoing, incoming] = await Promise.all([
      this.outbox.findOne({
        ...scope(line), messageId: id, 'message.recipient.kind': from.kind, 'message.recipient.value': from.value,
      }).select('module route status').lean(),
      this.inbox.findOne({
        ...scope(line), _id: eventKey(line.wabaId, line.phoneNumberId, id, 'text'),
        'event.kind': 'text', 'event.from.kind': from.kind, 'event.from.value': from.value,
      }).select('route state').lean(),
    ]);
    if (outgoing && incoming) return null;
    if (outgoing) {
      if (!['accepted', 'sent', 'delivered', 'read'].includes(outgoing.status)
        || (outgoing.module !== 'turnos' && outgoing.module !== 'pedidos')) return null;
      return storedRoute(outgoing.route, outgoing.module);
    }
    return incoming?.state === 'assigned' ? storedRoute(incoming.route) : null;
  }

  async listPending(line: Line, limit: number) {
    // The count and the page must describe the same rows even when another administrator is assigning.
    type Group = { row: PendingText; count: number; recent: string[] };
    const [page] = await this.inbox.aggregate<{ counts: { total: number }[]; items: Group[] }>([
      { $match: { ...scope(line), state: 'pending', 'event.kind': 'text' } },
      { $sort: { 'event.occurredAt': 1, createdAt: 1, _id: 1 } },
      { $group: {
        _id: { $ifNull: ['$advisorGroup', '$_id'] }, row: { $last: '$$ROOT' }, count: { $sum: 1 },
        recent: { $lastN: { input: '$event.text', n: 5 } }, firstAt: { $first: '$event.occurredAt' },
      } },
      { $sort: { firstAt: 1, _id: 1 } },
      { $facet: { counts: [{ $count: 'total' }], items: [{ $limit: limit }] } },
    ]);
    const items = page.items.map(({ row, count, recent }) => row.advisorGroup
      ? { ...row, messageCount: count, event: { ...row.event, text: recent.join('\n') } }
      : row);
    return { total: page.counts[0]?.total ?? 0, items };
  }

  async assignPending(line: Line, id: string, module: AssignedRoute['module'], actorId: string, now: Date) {
    return this.inbox.findOneAndUpdate(
      { ...scope(line), _id: id, state: 'pending', 'event.kind': 'text', advisorGroup: { $exists: false } },
      { $set: { state: 'assigned', route: moduleRoute(module), assignedBy: actorId, assignedAt: now } },
      { returnDocument: 'after', writeConcern: { w: 'majority' } },
    ).lean<PendingText | null>();
  }

  async hasPendingOptOut(businessId: string, contact: WhatsAppContact) {
    return !!await this.inbox.exists({
      businessId, 'event.from.kind': contact.kind, 'event.from.value': contact.value, optOut: true, state: 'waiting',
    });
  }

  async latest(line: Line, phone: string) {
    // A newer text (including STOP) may still be waiting in another worker's batch.
    const latest = await this.inbox.findOne({
      ...scope(line), state: { $in: ['pending', 'assigned', 'waiting', 'handled', 'closed'] },
      'event.kind': 'text', 'event.from.kind': 'phone', 'event.from.value': phone,
    }).sort({ 'event.occurredAt': -1, createdAt: -1, _id: -1 }).lean<(PendingText & { state: string }) | null>();
    return latest && latest.state !== 'waiting' ? latest : null;
  }

  async turnRequest(line: Line, phone: string, ticketId: string) {
    return this.inbox.findOne({
      ...scope(line), state: 'assigned', serviceTurnId: ticketId, 'route.module': 'turnos', 'route.ticketId': ticketId,
      'event.kind': 'text', 'event.from.kind': 'phone', 'event.from.value': phone,
    }).lean<PendingText | null>();
  }

  async enqueue(dispatch: Dispatch, now: Date): Promise<WhatsAppSendResult> {
    const requestId = randomUUID();
    const { notice } = dispatch;
    const row = {
      _id: requestId, ...scope(dispatch), key: dispatch.key, message: dispatch.message, module: dispatch.module,
      route: dispatch.route, notice, status: 'queued', attempts: 0, dispatchAttempts: 0, statusAt: now, createdAt: now, dueAt: now,
    } as const;
    try {
      if (notice?.serviceSourceId && notice.request.event === 'turn-created') {
        const { ticketId, recipient, occurredAt } = notice.request;
        // Reserve the customer's request and its first reply together, including on concurrent retries.
        return await inMongoTransaction<WhatsAppSendResult>(this.inbox.db, async session => {
          const prior = await this.outbox.findOne({ ...scope(dispatch), key: dispatch.key }).session(session).lean();
          if (prior) return { status: 'duplicate', requestId: prior._id };
          const bound = await this.inbox.updateOne({
            ...scope(dispatch), _id: notice.serviceSourceId, serviceTurnId: { $exists: false }, advisorGroup: { $exists: false },
            'event.kind': 'text', 'event.from.kind': 'phone', 'event.from.value': recipient.value,
            'event.occurredAt': { $lte: occurredAt }, createdAt: { $lte: occurredAt },
            $or: [
              { state: 'pending', route: { $exists: false } },
              { state: 'assigned', 'route.module': 'turnos', 'route.ticketId': null },
            ],
          }, { $set: { state: 'assigned', route: { module: 'turnos', ticketId }, serviceTurnId: ticketId, assignedAt: now } }, { session });
          if (!bound.modifiedCount) return { status: 'rejected', reason: 'stale-event' };
          await this.outbox.create([row], { session });
          return { status: 'queued', requestId };
        });
      }
      await this.outbox.create(row);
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

  async forTurn(businessId: string, ticketId: string): Promise<WhatsAppTurnDelivery[]> {
    if (typeof businessId !== 'string' || !businessId.trim() || typeof ticketId !== 'string' || !ticketId.trim()) return [];
    // Read the same rows the worker updates. Never copy provider payloads or contact data into Turnos.
    return this.outbox.aggregate<WhatsAppTurnDelivery>([
      { $match: {
        businessId, module: 'turnos', 'route.module': 'turnos', 'route.ticketId': ticketId,
        'notice.request.businessId': businessId, 'notice.request.module': 'turnos', 'notice.request.ticketId': ticketId,
        'notice.request.event': { $in: ['turn-created', 'turn-called'] },
        $or: [
          { 'message.content.kind': 'template' },
          { 'message.content.kind': 'text', 'notice.serviceSourceId': { $type: 'string' } },
        ],
      } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $project: {
        _id: 0, requestId: '$_id', event: '$notice.request.event', status: 1, at: '$statusAt',
        mode: { $cond: [{ $eq: ['$message.content.kind', 'text'] }, 'service', 'template'] },
        attempts: '$dispatchAttempts',
        nextAttemptAt: { $cond: [{ $and: [
          { $eq: ['$status', 'queued'] }, { $gt: ['$attempts', 0] },
        ] }, '$dueAt', '$$REMOVE'] },
        reason: { $cond: [{ $and: [
          { $eq: ['$status', 'failed'] }, { $in: ['$code', publicNoticeReasons] },
        ] }, '$code', '$$REMOVE'] },
      } },
    ]).exec();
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

  async beginDispatch(job: OutgoingJob, now: Date): Promise<'send' | 'skip' | Receipt> {
    if (job.attempts > 1) {
      const pending = await this.inbox.findOne({
        ...scope(job), state: 'waiting', 'event.kind': 'status', 'event.requestId': job._id,
      }).select('event').lean();
      if (pending?.event.kind === 'status') return pending.event;
    }
    // A lease counts worker claims. Count a provider attempt only when all local checks passed.
    const claim = await this.outbox.updateOne({
      ...scope(job), _id: job._id, status: 'sending', attempts: job.attempts, dueAt: { $gt: now },
      messageId: { $exists: false }, dispatchAttempts: { $ne: job.attempts },
    }, { $set: { dispatchAttempts: job.attempts } });
    return claim.modifiedCount === 1 ? 'send' : 'skip';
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
      ...match, $and: [{ $or: [
        { status: { $in: prior } },
        // A delayed acknowledgement cancels a scheduled retry, never a first unsent attempt.
        { status: 'queued', attempts: { $gt: 0 } },
      ] }],
      ...(event.status === 'failed' && { $nor: [{ status: 'sent' as const, statusAt: { $gt: event.occurredAt } }] }),
    }, {
      $set: { status: event.status, statusAt: event.occurredAt, messageId: event.messageId,
        ...(event.status === 'failed' && { code: event.code ? 'meta-' + event.code : 'meta-delivery-failed' }) },
      $unset: { dueAt: 1, ...(event.status !== 'failed' && { code: 1 }) },
    }, { returnDocument: 'after' }).lean<OutgoingJob | null>();
  }
}
