import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Schema, type Model } from 'mongoose';
import type { WhatsAppContact } from '../domain/channel';
import {
  type Conversation, type MenuActivation, menuKey, type MenuStep, WhatsAppMenuStore, WINDOW_MS,
} from '../domain/conversation';
import type { AssignedRoute } from '../domain/events';
import { windowEndsAt } from '../domain/messaging-rules';
import { type Line, type OutgoingJob, type PendingText, sameLine } from '../domain/queue';
import { WhatsAppConnectionRecord } from './mongo-whatsapp-connection.repository';
import { INBOX, type InboxRow, OUTBOX, type OutboxRow } from './mongo-whatsapp-queue';

export const CONVERSATIONS = 'WhatsAppConversation';
export const ConversationSchema = new Schema({
  _id: String, state: String, version: String, lastAt: Date, sourceId: String, route: Schema.Types.Mixed,
  advisorGroup: String, expiresAt: Date,
}, { collection: 'whatsapp_conversations', versionKey: false });
ConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type RecordState = Conversation & { _id: string; expiresAt?: Date };
const scope = ({ businessId, phoneNumberId, wabaId }: Line) => ({ businessId, phoneNumberId, wabaId });
const binding = ({ businessId, phoneNumberId, wabaId }: Line) => ({ _id: businessId, phoneNumberId, wabaId });
const sessionKey = (line: Line, contact: WhatsAppContact) =>
  createHash('sha256').update(JSON.stringify([scope(line), contact.kind, contact.value])).digest('hex');
const majority = { writeConcern: { w: 'majority' as const } };

@Injectable()
export class MongoWhatsAppMenuStore extends WhatsAppMenuStore {
  constructor(
    @InjectModel(INBOX) private readonly inbox: Model<InboxRow>,
    @InjectModel(OUTBOX) private readonly outbox: Model<OutboxRow>,
    @InjectModel(CONVERSATIONS) private readonly conversations: Model<RecordState>,
    @InjectModel(WhatsAppConnectionRecord.name) private readonly connections: Model<WhatsAppConnectionRecord>,
  ) { super(); }

  async lastOptOut(line: Line, contact: WhatsAppContact) {
    const row = await this.conversations.findOne({ _id: sessionKey(line, contact), state: 'opted-out' }).select('lastAt').lean();
    return row?.lastAt ?? null;
  }

  async activation(line: Line) {
    const row = await this.connections.findOne(binding(line)).select('welcomeMenu').lean();
    return row?.welcomeMenu && sameLine(row.welcomeMenu, line) ? row.welcomeMenu : null;
  }

  async configure(line: Line, enabled: boolean, now: Date) {
    const update = enabled
      ? { $set: { welcomeMenu: { ...scope(line), version: randomUUID(), activatedAt: now } } }
      : { $unset: { welcomeMenu: 1 } };
    const saved = await this.connections.updateOne(binding(line), update, majority);
    return saved.matchedCount === 1;
  }

  async transition(entry: PendingText, activation: MenuActivation | null, now: Date,
    decide: (previous: Conversation | null, prompt: OutgoingJob | null) => MenuStep) {
    const { event, _id: sourceId } = entry;
    const key = sessionKey(entry, event.from);
    const lastAt = event.occurredAt;
    // A single transaction owns the inbound, the conversation cursor and any automatic reply.
    return this.inbox.db.transaction(async session => {
      const claim = { ...scope(entry), _id: sourceId, state: 'waiting', attempts: entry.attempts };
      const row = await this.inbox.findOne(claim).session(session).lean();
      if (!row) return null;
      const current = await this.conversations.findById(key).session(session).lean<RecordState | null>();
      const valid = current && (current.state === 'opted-out' || (current.version === activation?.version
        && now.getTime() - current.lastAt.getTime() < WINDOW_MS && lastAt.getTime() - current.lastAt.getTime() < WINDOW_MS));
      const previous = valid ? current : null;
      const prompt = previous?.state === 'menu'
        ? await this.outbox.findOne({ ...scope(entry), key: menuKey(previous.sourceId), module: 'menu' })
          .session(session).lean<OutgoingJob | null>() : null;
      const step = decide(previous, prompt);
      if (!activation && step.state !== 'opted-out') return undefined;
      const age = now.getTime() - lastAt.getTime();
      // Late deliveries cannot roll a conversation back or trigger a fresh send.
      if (step.state !== 'opted-out' && (age >= WINDOW_MS || age < 0 || !activation || row.createdAt < activation.activatedAt
        || (current && lastAt < current.lastAt))) {
        await this.inbox.updateOne(claim, { $set: { state: 'pending' }, $unset: { dueAt: 1 } }, { session });
        return null;
      }
      const advisorGroup = step.state === 'advisor' ? previous?.advisorGroup ?? sourceId : undefined;
      if (current?.advisorGroup && current.advisorGroup !== advisorGroup) {
        await this.inbox.updateMany({ ...scope(entry), advisorGroup: current.advisorGroup, state: 'pending' },
          { $set: { state: 'closed' } }, { session });
      }
      const state = advisorGroup ? 'pending' : step.route ? 'assigned' : 'handled';
      await this.inbox.updateOne(claim, {
        $set: { state, menuState: step.state, advisorGroup, route: step.route, ...(step.route && { assignedAt: now }) },
        $unset: { dueAt: 1 },
      }, { session });
      const next = {
        _id: key, state: step.state, version: activation?.version ?? 'off', lastAt, sourceId, advisorGroup, route: step.route,
        // Expiry is also checked above. A revoked contact must not be re-enabled by the TTL monitor.
        ...(step.state !== 'opted-out' && { expiresAt: new Date(lastAt.getTime() + WINDOW_MS) }),
      };
      await this.conversations.replaceOne({ _id: key }, next, { upsert: true, session });
      if (activation && step.reply && step.state !== 'opted-out') {
        await this.outbox.create([{
          _id: randomUUID(), ...scope(entry), module: 'menu', key: menuKey(sourceId), menuVersion: activation.version,
          menuModules: step.modules, message: { recipient: event.from, content: step.reply },
          status: 'queued', attempts: 0, statusAt: now, createdAt: now, dueAt: now,
        }], { session });
      }
      return step;
    }, majority);
  }

  async canDispatch(job: OutgoingJob, now: Date) {
    const contact = job.message.recipient;
    const current = await this.conversations.findById(sessionKey(job, contact)).lean();
    if (!current || current.state === 'opted-out' || current.version !== job.menuVersion
      || menuKey(current.sourceId) !== job.key || !windowEndsAt(current.lastAt, now)) return false;
    const latest = await this.inbox.findOne({
      ...scope(job), 'event.kind': 'text', 'event.from.kind': contact.kind, 'event.from.value': contact.value,
      state: { $ne: 'ignored' },
    }).sort({ 'event.occurredAt': -1, createdAt: -1, _id: -1 }).select('_id event.messageId').lean();
    const content = job.message.content;
    return latest?._id === current.sourceId && content.kind !== 'template' && content.replyToMessageId === latest.event.messageId;
  }

  async resolveAdvisor(line: Line, id: string, route: AssignedRoute | null, actorId: string, now: Date) {
    return this.inbox.db.transaction(async session => {
      const entry = await this.inbox.findOne({ ...scope(line), _id: id, 'event.kind': 'text', state: 'pending' })
        .session(session).lean<PendingText | null>();
      if (!entry?.advisorGroup) return null;
      const filter = { ...scope(line), state: 'pending', advisorGroup: entry.advisorGroup };
      const messages = await this.inbox.find(filter).sort({ 'event.occurredAt': 1, createdAt: 1, _id: 1 })
        .session(session).lean<PendingText[]>();
      if (messages.at(-1)?._id !== id) return [];
      await this.inbox.updateMany(filter, {
        $set: { state: route ? 'assigned' : 'closed', menuState: route?.module ?? 'closed',
          assignedBy: actorId, assignedAt: now, ...(route && { route }) },
      }, { session });
      // An expired handoff may be archived, but may never reopen or overwrite a newer conversation.
      await this.conversations.updateOne({ _id: sessionKey(line, entry.event.from), advisorGroup: entry.advisorGroup }, {
        $set: { state: route?.module ?? 'closed', sourceId: '', ...(route && { route }) }, $unset: { advisorGroup: 1 },
      }, { session });
      return messages;
    }, majority);
  }
}
