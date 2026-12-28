import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { WhatsAppConnections } from '../domain/queue';
import type { MenuActivation } from '../domain/conversation';
import { WhatsAppTokenCipher, type WhatsAppTokenScope } from './whatsapp-token.cipher';

interface WhatsAppCredentials extends WhatsAppTokenScope {
  accessToken: string;
}

@Schema({ collection: 'whatsapp_connections', versionKey: false })
export class WhatsAppConnectionRecord {
  /** The business ID is also the primary key of its single connection. */
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: String, required: true })
  wabaId: string;

  @Prop({ type: String, required: true, unique: true })
  phoneNumberId: string;

  @Prop({ type: String, required: true, select: false })
  encryptedAccessToken: string;

  @Prop({ type: Object })
  welcomeMenu?: MenuActivation;
}

export const WhatsAppConnectionSchema = SchemaFactory.createForClass(WhatsAppConnectionRecord);

function toScope(record: WhatsAppConnectionRecord): WhatsAppTokenScope {
  return { businessId: record._id, wabaId: record.wabaId, phoneNumberId: record.phoneNumberId };
}

@Injectable()
export class MongoWhatsAppConnectionRepository implements OnModuleInit, WhatsAppConnections {
  constructor(
    @InjectModel(WhatsAppConnectionRecord.name) private readonly model: Model<WhatsAppConnectionRecord>,
    private readonly cipher: WhatsAppTokenCipher,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.model.init();
  }

  async save({ businessId, wabaId, phoneNumberId, accessToken }: WhatsAppCredentials, sameLineOnly = false): Promise<void> {
    const encryptedAccessToken = this.cipher.encrypt({ businessId, wabaId, phoneNumberId }, accessToken);
    try {
      await this.model.updateOne(
        { _id: businessId, ...(sameLineOnly && { wabaId, phoneNumberId }) },
        { $set: { wabaId, phoneNumberId, encryptedAccessToken } },
        { upsert: true, runValidators: true },
      );
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 11000) {
        throw new Error('WhatsApp connection already assigned');
      }
      throw error;
    }
  }

  async find(businessId: string): Promise<WhatsAppTokenScope | null> {
    if (typeof businessId !== 'string' || !businessId) return null;
    const record = await this.model.findById(businessId).lean();
    return record ? toScope(record) : null;
  }

  async findByLine(wabaId: string, phoneNumberId: string): Promise<WhatsAppTokenScope | null> {
    const record = await this.model.findOne({ wabaId, phoneNumberId }).lean();
    return record ? toScope(record) : null;
  }

  async findCredentials(businessId: string): Promise<WhatsAppCredentials | null> {
    if (typeof businessId !== 'string' || !businessId) return null;
    const record = await this.model.findById(businessId).select('+encryptedAccessToken').lean();
    if (!record) return null;
    const scope = toScope(record);
    return { ...scope, accessToken: this.cipher.decrypt(scope, record.encryptedAccessToken) };
  }
}
