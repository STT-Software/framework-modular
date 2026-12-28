import { Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  WHATSAPP_ACTIONS, WHATSAPP_EVENTS, WhatsAppDemoConflict,
  type WhatsAppActivity, type WhatsAppDemo, type WhatsAppPreference,
} from '../domain/whatsapp-demo';
import { WhatsAppDemoRepository } from '../domain/whatsapp-demo.repository';

const eventIds = WHATSAPP_EVENTS.map(event => event.id);

/** The business id is the primary key. Even the initial save is safe against concurrent requests. */
@Schema({ collection: 'business_whatsapp_demos', versionKey: false })
export class WhatsAppDemoRecord implements WhatsAppDemo {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Number, required: true })
  version: number;

  @Prop({ type: Boolean, required: true })
  connected: boolean;

  @Prop({ type: Date, default: null })
  lastCheckedAt: Date | null;

  @Prop({ type: [{
    _id: false,
    id: { type: String, enum: eventIds, required: true },
    enabled: { type: Boolean, required: true },
    text: { type: String, required: true, maxlength: 500 },
  }] })
  preferences: WhatsAppPreference[];

  @Prop({ type: [{
    _id: false,
    action: { type: String, enum: WHATSAPP_ACTIONS, required: true },
    at: { type: Date, required: true },
    eventId: { type: String, enum: eventIds },
  }] })
  history: WhatsAppActivity[];
}

export const WhatsAppDemoSchema = SchemaFactory.createForClass(WhatsAppDemoRecord);

@Injectable()
export class MongoWhatsAppDemoRepository implements WhatsAppDemoRepository {
  constructor(@InjectModel(WhatsAppDemoRecord.name) private readonly model: Model<WhatsAppDemoRecord>) {}

  async find(businessId: string): Promise<WhatsAppDemo | null> {
    return this.model.findById(businessId).select('-_id').lean<WhatsAppDemo>().exec();
  }

  async save(businessId: string, expectedVersion: number, next: WhatsAppDemo): Promise<void> {
    if (expectedVersion === 0) {
      try {
        await this.model.create({ _id: businessId, ...next });
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 11000) throw new WhatsAppDemoConflict();
        throw error;
      }
      return;
    }
    const result = await this.model.updateOne({ _id: businessId, version: expectedVersion }, { $set: next }, { runValidators: true });
    if (!result.matchedCount) throw new WhatsAppDemoConflict();
  }
}
