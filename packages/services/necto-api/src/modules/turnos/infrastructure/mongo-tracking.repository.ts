import { Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { TrackingRepository, type TrackingAttempt, type TrackingKey, type TrackingMessage, type TrackingNotice } from '../domain/tracking';

// Store only the outcome of admission to the shared channel. Receipts belong to its outbox.
@Schema({ collection: 'turnos_tracking_attempts', versionKey: false })
export class TrackingAttemptRecord {
  @Prop({ type: String, required: true }) businessId: string;
  @Prop({ type: String, required: true }) ticketId: string;
  @Prop({ type: String, required: true, enum: ['created', 'called'] }) kind: TrackingAttempt['kind'];
  @Prop({ type: String }) requestId?: string;
  @Prop({ type: String }) reason?: string;
  @Prop({ type: Date, required: true }) at: Date;
}
export const TrackingAttemptSchema = SchemaFactory.createForClass(TrackingAttemptRecord);
TrackingAttemptSchema.index({ businessId: 1, ticketId: 1, kind: 1 }, { unique: true });
TrackingAttemptSchema.index({ at: 1 }, { expireAfterSeconds: 48 * 3600 });

@Schema({ collection: 'turnos_tracking_simulations', versionKey: false })
export class TrackingSimulationRecord {
  @Prop({ type: String, required: true }) businessId: string;
  @Prop({ type: String, required: true }) ticketId: string;
  @Prop({ type: String, required: true }) deduplicationKey: string;
  @Prop({ type: String, required: true }) kind: TrackingNotice;
  @Prop({ type: String, required: true }) text: string;
  @Prop({ type: Date, required: true }) at: Date;
}
export const TrackingSimulationSchema = SchemaFactory.createForClass(TrackingSimulationRecord);
TrackingSimulationSchema.index({ businessId: 1, ticketId: 1, deduplicationKey: 1 }, { unique: true });
TrackingSimulationSchema.index({ at: 1 }, { expireAfterSeconds: 48 * 3600 });

@Schema({ collection: 'turnos_tracking_links', versionKey: false })
export class TrackingLinkRecord {
  @Prop({ type: String, required: true }) businessId: string;
  @Prop({ type: String, required: true }) ticketId: string;
  @Prop({ type: String, required: true }) hash: string;
  @Prop({ type: Date, required: true }) expiresAt: Date;
}
export const TrackingLinkSchema = SchemaFactory.createForClass(TrackingLinkRecord);
TrackingLinkSchema.index({ hash: 1 }, { unique: true });
TrackingLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

@Injectable()
export class MongoTrackingRepository extends TrackingRepository {
  constructor(
    @InjectModel(TrackingSimulationRecord.name) private readonly messages: Model<TrackingSimulationRecord>,
    @InjectModel(TrackingLinkRecord.name) private readonly links: Model<TrackingLinkRecord>,
    @InjectModel(TrackingAttemptRecord.name) private readonly submissions: Model<TrackingAttemptRecord>,
  ) { super(); }

  async recordAttempt(key: TrackingKey, attempt: TrackingAttempt) {
    await this.submissions.updateOne(
      { ...key, kind: attempt.kind }, { $setOnInsert: attempt }, { upsert: true },
    );
  }
  async attempts(key: TrackingKey) {
    return this.submissions.find({ ...key }, { _id: 0, kind: 1, at: 1, requestId: 1, reason: 1 }).lean<TrackingAttempt[]>();
  }

  async record(key: TrackingKey, deduplicationKey: string, message: TrackingMessage) {
    const result = await this.messages.updateOne(
      { ...key, deduplicationKey }, { $setOnInsert: message }, { upsert: true },
    );
    return result.upsertedCount === 1;
  }
  async history(key: TrackingKey) {
    return this.messages.find({ ...key }, { _id: 0, kind: 1, text: 1, at: 1 })
      .sort({ at: -1, _id: -1 }).limit(10).lean<TrackingMessage[]>();
  }
  async saveLink(key: TrackingKey, hash: string, expiresAt: Date) {
    await this.links.create({ ...key, hash, expiresAt });
  }
  async resolveLink(hash: string, now: Date) {
    return this.links.findOne({ hash, expiresAt: { $gt: now } }, { _id: 0, businessId: 1, ticketId: 1 }).lean<TrackingKey | null>();
  }
}
