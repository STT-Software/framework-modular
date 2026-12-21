import { Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AutomaticRepository, type AutomaticSession, type SessionKey } from '../domain/automatic';

@Schema({ collection: 'turnos_automatic_sessions', versionKey: false })
export class AutomaticRecord implements AutomaticSession {
  @Prop({ type: String, required: true }) businessId: string;
  @Prop({ type: String, required: true }) operatorId: string;
  @Prop({ type: String, required: true }) queueId: string;
  @Prop({ type: String, required: true }) state: AutomaticSession['state'];
  @Prop({ type: String, default: null }) ticketId: string | null;
  @Prop({ type: Date, default: null }) nextAt: Date | null;
  @Prop({ type: Boolean, default: false }) arrived: boolean;
}
export const AutomaticSchema = SchemaFactory.createForClass(AutomaticRecord);
AutomaticSchema.index({ businessId: 1, operatorId: 1, queueId: 1 }, { unique: true });

@Injectable()
export class MongoAutomaticRepository implements AutomaticRepository {
  constructor(@InjectModel(AutomaticRecord.name) private readonly model: Model<AutomaticRecord>) {
    model.db.base.set('transactionAsyncLocalStorage', true);
  }
  get({ businessId, operatorId, queueId }: SessionKey) {
    return this.model.findOne({ businessId, operatorId, queueId }, { _id: 0 }).lean<AutomaticSession | null>().exec();
  }
  list(businessId: string, operatorId: string) {
    return this.model.find({ businessId, operatorId }, { _id: 0 }).lean<AutomaticSession[]>().exec();
  }
  async save(session: AutomaticSession) {
    const { businessId, operatorId, queueId } = session;
    await this.model.updateOne({ businessId, operatorId, queueId }, { $set: session }, { upsert: true });
  }
  async clearQueue(businessId: string, queueId: string) {
    await this.model.deleteMany({ businessId, queueId });
  }
  async revoke(businessId: string, operatorId: string, allowed: string[]) {
    await this.model.deleteMany({ businessId, operatorId, queueId: { $nin: allowed } });
  }
  transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.model.db.transaction(work);
  }
}
