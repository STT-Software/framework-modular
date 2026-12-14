import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type Types } from 'mongoose';
import type { PendingSupportBusinessAction } from '../domain/support-business-action';
import { SupportCaseRepository, type SupportCase, type SupportCaseStatus, type SupportEvent } from '../domain/support-case';
import { SupportCaseRecord } from './support-case.schema';

function toDomain(record: SupportCaseRecord & { _id: Types.ObjectId }): SupportCase {
  return {
    id: record._id.toString(),
    clientId: record.clientId,
    type: record.type,
    subject: record.subject,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    history: record.history,
    pendingAction: record.pendingAction,
  };
}

function pendingActionFilter(action: PendingSupportBusinessAction) {
  return {
    'pendingAction.operationId': action.operationId,
    'pendingAction.requestFingerprint': action.requestFingerprint,
    'pendingAction.at': action.at,
  };
}

@Injectable()
export class MongoSupportCaseRepository extends SupportCaseRepository {
  constructor(@InjectModel(SupportCaseRecord.name) private readonly model: Model<SupportCaseRecord>) { super(); }

  async list(): Promise<SupportCase[]> {
    const records = await this.model.find().sort({ updatedAt: -1, _id: -1 }).lean().exec();
    return records.map(toDomain);
  }

  async findById(id: string): Promise<SupportCase | null> {
    const record = await this.model.findById(id).lean().exec();
    return record && toDomain(record);
  }

  async create(input: Omit<SupportCase, 'id'>): Promise<SupportCase> {
    return toDomain(await this.model.create(input));
  }

  async updateOpen(id: string, event: SupportEvent, status: SupportCaseStatus): Promise<SupportCase | null> {
    // Keep the state and history in the same atomic write, including when notes and resolution race.
    const filter = { _id: id, status: 'open' as const, ...(status === 'resolved' ? { pendingAction: null } : {}) };
    const record = await this.model.findOneAndUpdate(
      filter,
      { $set: { status }, $max: { updatedAt: event.at }, $push: { history: event } },
      { returnDocument: 'after' },
    ).lean().exec();
    return record && toDomain(record);
  }

  async reserveAction(id: string, action: PendingSupportBusinessAction): Promise<SupportCase | null> {
    const record = await this.model.findOneAndUpdate(
      { _id: id, status: 'open', pendingAction: null, 'history.action.operationId': { $ne: action.operationId } },
      { $set: { pendingAction: action }, $max: { updatedAt: action.at } },
      { returnDocument: 'after' },
    ).lean().exec();
    return record && toDomain(record);
  }

  async completeAction(id: string, action: PendingSupportBusinessAction, event: SupportEvent): Promise<SupportCase | null> {
    const record = await this.model.findOneAndUpdate(
      { _id: id, status: 'open', ...pendingActionFilter(action) },
      { $unset: { pendingAction: '' }, $max: { updatedAt: event.at }, $push: { history: event } },
      { returnDocument: 'after' },
    ).lean().exec();
    return record && toDomain(record);
  }

  async releaseAction(id: string, action: PendingSupportBusinessAction): Promise<void> {
    await this.model.updateOne({ _id: id, ...pendingActionFilter(action) }, { $unset: { pendingAction: '' } }).exec();
  }
}
