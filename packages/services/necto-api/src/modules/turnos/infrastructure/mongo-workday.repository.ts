import { Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, type Model } from 'mongoose';
import { WorkdayChangedError } from '../domain/errors';
import type { TicketActor } from '../domain/ticket';
import { WorkdayRepository, type Closure, type QueueSummary, type WorkdayState } from '../domain/workday';
import { AutomaticRecord } from './mongo-automatic.repository';
import { TicketRecord } from './ticket.schema';

@Schema({ collection: 'turnos_workdays', versionKey: false })
export class WorkdayRecord implements WorkdayState {
  @Prop({ type: String }) _id: string;
  @Prop({ type: Number, default: 0 }) revision: number;
  @Prop({ type: String, default: null }) closedDay: string | null;
  @Prop({ type: String, default: null }) closureId: string | null;
}
export const WorkdaySchema = SchemaFactory.createForClass(WorkdayRecord);

@Schema({ collection: 'turnos_closures', versionKey: false })
export class ClosureRecord implements Closure {
  @Prop({ type: String, required: true }) businessId: string;
  @Prop({ type: String, required: true }) id: string;
  @Prop({ type: String, required: true }) day: string;
  @Prop({ type: String, required: true }) timezone: string;
  @Prop({ type: Date, required: true }) at: Date;
  @Prop({ type: MongoSchema.Types.Mixed, required: true }) by: TicketActor;
  @Prop({ type: Number, required: true }) cancelledWaiting: number;
  @Prop({ type: Number, required: true }) carried: number;
  @Prop({ type: [MongoSchema.Types.Mixed], required: true }) queues: QueueSummary[];
  @Prop({ type: Date, default: null }) reopenedAt: Date | null;
  @Prop({ type: MongoSchema.Types.Mixed, default: null }) reopenedBy: TicketActor | null;
}
export const ClosureSchema = SchemaFactory.createForClass(ClosureRecord);
ClosureSchema.index({ businessId: 1, at: -1, _id: -1 });

const initial = (): WorkdayState => ({ revision: 0, closedDay: null, closureId: null });

@Injectable()
export class MongoWorkdayRepository implements WorkdayRepository {
  constructor(
    @InjectModel(WorkdayRecord.name) private readonly days: Model<WorkdayRecord>,
    @InjectModel(ClosureRecord.name) private readonly closures: Model<ClosureRecord>,
    @InjectModel(TicketRecord.name) private readonly tickets: Model<TicketRecord>,
    @InjectModel(AutomaticRecord.name) private readonly sessions: Model<AutomaticRecord>,
  ) {}

  async state(businessId: string) {
    return await this.days.findById(businessId).lean<WorkdayState>() ?? initial();
  }

  async lock(businessId: string) {
    return await this.days.findOneAndUpdate({ _id: businessId }, { $inc: { revision: 1 } },
      { upsert: true, returnDocument: 'before' }).lean<WorkdayState>() ?? initial();
  }

  async summary(businessId: string, from: Date, to: Date) {
    const today = { $and: [{ $gte: ['$createdAt', from] }, { $lt: ['$createdAt', to] }] };
    const status = (value: string) => ({ $eq: ['$status', value] });
    const count = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });
    return this.tickets.aggregate<QueueSummary>([
      { $match: { businessId, $or: [{ createdAt: { $gte: from, $lt: to } }, { status: { $in: ['waiting', 'attending'] } }] } },
      { $group: {
        _id: '$queueId', name: { $first: '$queueName' }, created: count(today),
        completed: count({ $and: [today, status('completed')] }),
        cancelled: count({ $and: [today, status('cancelled')] }),
        noShow: count({ $and: [today, status('no-show')] }),
        waiting: count(status('waiting')), attending: count(status('attending')),
        carried: count({ $lt: ['$createdAt', from] }),
      } },
      { $set: { queueId: '$_id' } }, { $unset: '_id' }, { $sort: { queueId: 1 } },
    ]).exec();
  }

  recent(businessId: string) {
    return this.closures.find({ businessId }).sort({ at: -1, _id: -1 }).limit(20).lean<Closure[]>().exec();
  }

  async cancelWaiting(businessId: string, by: TicketActor, at: Date) {
    const result = await this.tickets.updateMany({ businessId, status: 'waiting' }, {
      $set: { status: 'cancelled', finishedAt: at, lastEventAt: at, cancelReason: 'Cierre de jornada' },
      $push: { events: { type: 'cancelled', at, by, automatic: false } },
    });
    return result.modifiedCount;
  }

  async close(businessId: string, closure: Closure) {
    await this.sessions.deleteMany({ businessId });
    await this.closures.create({ businessId, ...closure });
    await this.days.updateOne({ _id: businessId }, { $set: { closedDay: closure.day, closureId: closure.id } });
  }

  async reopen(businessId: string, id: string, actor: TicketActor, at: Date) {
    const result = await this.closures.updateOne({ businessId, id, reopenedAt: null }, { $set: { reopenedAt: at, reopenedBy: actor } });
    if (!result.modifiedCount) throw new WorkdayChangedError();
    await this.days.updateOne({ _id: businessId }, { $set: { closedDay: null, closureId: null } });
  }
}
