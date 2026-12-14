import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter } from 'mongoose';
import type { Business, BusinessProfile, BusinessStatus } from '../domain/business';
import type { BusinessSupportSnapshot } from '../domain/business-support-operations';
import {
  BusinessRepository,
  type BusinessChange,
  type BusinessSupportPatch,
  type IdempotencyMark,
  type ListQuery,
  type NewBusiness,
  type StoredBusinessSupportReceipt,
} from '../domain/business.repository';
import { BusinessCreationTransferredError, IdempotencyKeyReusedError } from '../domain/errors';
import { BusinessRecord } from './business.schema';

type Lean = BusinessRecord & { _id: unknown };

interface MongoDuplicateKeyError {
  code: number;
  keyPattern?: Record<string, unknown>;
}

function isDuplicateKeyError(error: unknown): error is MongoDuplicateKeyError {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

/** A malformed id is simply "not found", never a database error. */
const OBJECT_ID = /^[a-f0-9]{24}$/;

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toDomain(record: Lean): Business {
  return {
    id: String(record._id),
    ownerId: record.ownerId,
    name: record.name,
    legalName: record.legalName,
    taxId: record.taxId,
    phone: record.phone,
    address: record.address,
    supportEmail: record.supportEmail,
    website: record.website,
    category: record.category,
    categoryOther: record.categoryOther,
    currency: record.currency,
    timezone: record.timezone,
    modules: record.modules,
    status: record.status,
    boss: {
      assignmentId: record.boss.assignmentId,
      name: record.boss.name,
      email: record.boss.email,
      assignedAt: record.boss.assignedAt,
    },
    version: record.version,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

@Injectable()
export class MongoBusinessRepository extends BusinessRepository {
  constructor(@InjectModel(BusinessRecord.name) private readonly model: Model<BusinessRecord>) {
    super();
  }

  async insert(business: NewBusiness, mark: IdempotencyMark): Promise<{ business: Business; created: boolean }> {
    try {
      const record = await this.model.create({
        ownerId: business.ownerId,
        ...business.profile,
        status: 'active',
        boss: business.boss,
        bossHistory: [],
        version: 1,
        deletedAt: null,
        deletedBy: null,
        idempotencyKey: mark.key,
        creationOwnerId: business.ownerId,
        creationIdempotencyKey: mark.key,
        fingerprint: mark.fingerprint,
      });
      return { business: toDomain(record.toObject() as Lean), created: true };
    } catch (error) {
      if (!isDuplicateKeyError(error) || !error.keyPattern
        || !('idempotencyKey' in error.keyPattern || 'creationIdempotencyKey' in error.keyPattern)) throw error;
      // The same owner already created a business with this key (a double click, or a retry): return it.
      const existing = await this.model.findOne({ $or: [
        { creationOwnerId: business.ownerId, creationIdempotencyKey: mark.key },
        { ownerId: business.ownerId, idempotencyKey: mark.key },
      ] }).lean<Lean>();
      if (!existing) throw error;
      if (existing.fingerprint !== mark.fingerprint) throw new IdempotencyKeyReusedError();
      if (existing.ownerId !== business.ownerId) throw new BusinessCreationTransferredError();
      return { business: toDomain(existing), created: false };
    }
  }

  async findOwned(ownerId: string, id: string): Promise<Business | null> {
    if (!OBJECT_ID.test(id)) return null;
    const record = await this.model.findOne({ _id: id, ownerId, deletedAt: null }).lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async findById(id: string): Promise<Business | null> {
    if (!OBJECT_ID.test(id)) return null;
    const record = await this.model.findOne({ _id: id, deletedAt: null }).lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async findActiveByBossEmail(email: string): Promise<Business[]> {
    const records = await this.model
      .find({ 'boss.email': email, status: 'active', deletedAt: null }, { bossHistory: 0 })
      .sort({ createdAt: 1, _id: 1 })
      .lean<Lean[]>();
    return records.map(toDomain);
  }

  async list(ownerId: string, query: ListQuery): Promise<{ items: Business[]; total: number }> {
    const filter: QueryFilter<BusinessRecord> = { ownerId, deletedAt: null };
    if (query.category) filter.category = query.category;
    if (query.status) filter.status = query.status;
    const text = query.q?.trim();
    if (text) {
      const pattern = new RegExp(escapeRegex(text), 'i');
      filter.$or = [{ name: pattern }, { 'boss.name': pattern }, { 'boss.email': pattern }, { address: pattern }];
    }
    const [records, total] = await Promise.all([
      this.model
        .find(filter, { bossHistory: 0 })
        .sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean<Lean[]>(),
      this.model.countDocuments(filter),
    ]);
    return { items: records.map(toDomain), total };
  }

  async listSupportOwned(ownerId: string): Promise<BusinessSupportSnapshot[]> {
    const records = await this.model.find({ ownerId, deletedAt: null }, {
      ownerId: 1, name: 1, status: 1, version: 1, supportEmail: 1, boss: 1,
    }).sort({ createdAt: -1, _id: -1 }).lean();
    return records.map((record) => ({
      id: record._id.toHexString(),
      ownerId: record.ownerId,
      name: record.name,
      active: record.status === 'active',
      version: record.version,
      contactEmail: record.supportEmail ?? null,
      administrator: { name: record.boss.name, email: record.boss.email },
    }));
  }

  async findSupportReceipt(businessId: string, operationId: string): Promise<StoredBusinessSupportReceipt | null> {
    if (!OBJECT_ID.test(businessId)) return null;
    const record = await this.model.findOne({ _id: businessId, 'supportReceipts.operationId': operationId }, {
      supportReceipts: { $elemMatch: { operationId } },
    }).lean();
    return record?.supportReceipts?.[0] ?? null;
  }

  async applySupportPatch(patch: BusinessSupportPatch, receipt: StoredBusinessSupportReceipt): Promise<Business | null> {
    const { id, ownerId, version } = receipt.before;
    if (!OBJECT_ID.test(id)) return null;
    const filter = { _id: id, ownerId, version, deletedAt: null, 'supportReceipts.operationId': { $ne: receipt.operationId } };
    const fields: Partial<BusinessRecord> = {};
    if (patch.supportEmail !== undefined) fields.supportEmail = patch.supportEmail;
    if (patch.boss) fields.boss = patch.boss;
    if (patch.ownerId !== undefined) {
      // Establish the unique creation index before moving a legacy document into the new namespace.
      await this.model.init();
      const mark = await this.model.findOne(filter, { idempotencyKey: 1, creationOwnerId: 1, creationIdempotencyKey: 1 }).lean();
      if (!mark) return null;
      fields.ownerId = patch.ownerId;
      fields.creationOwnerId = mark.creationOwnerId ?? ownerId;
      fields.creationIdempotencyKey = mark.creationIdempotencyKey ?? mark.idempotencyKey;
      // A colon cannot appear in a client Idempotency-Key, and this reserved key is unique to the business.
      fields.idempotencyKey = `transferred:${id}`;
    }

    const $push = { supportReceipts: receipt, ...(patch.revokedBoss ? { bossHistory: patch.revokedBoss } : {}) };
    const record = await this.model.findOneAndUpdate(
      filter, { $set: fields, $inc: { version: 1 }, $push }, { returnDocument: 'after' },
    ).lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async updateOwned(ownerId: string, id: string, expectedVersion: number, change: BusinessChange): Promise<Business | null> {
    if (!OBJECT_ID.test(id)) return null;
    const update: Record<string, unknown> = {
      $set: { ...change.profile, boss: change.boss },
      $inc: { version: 1 },
    };
    if (change.revokedBoss) update.$push = { bossHistory: change.revokedBoss };
    const record = await this.model
      .findOneAndUpdate({ _id: id, ownerId, version: expectedVersion, deletedAt: null }, update, { returnDocument: 'after' })
      .lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async findAdministered(bossEmail: string, id: string): Promise<Business | null> {
    if (!OBJECT_ID.test(id)) return null;
    const record = await this.model
      .findOne({ _id: id, 'boss.email': bossEmail, status: 'active', deletedAt: null })
      .lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async updateAdministered(bossEmail: string, id: string, patch: Partial<BusinessProfile>): Promise<Business | null> {
    if (!OBJECT_ID.test(id)) return null;
    // The boss and the status are part of the filter: if the boss was replaced or the business paused a moment ago, nothing is written.
    const record = await this.model
      .findOneAndUpdate(
        { _id: id, 'boss.email': bossEmail, status: 'active', deletedAt: null },
        { $set: patch, $inc: { version: 1 } },
        { returnDocument: 'after' },
      )
      .lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async setStatus(ownerId: string, id: string, status: BusinessStatus): Promise<Business | null> {
    if (!OBJECT_ID.test(id)) return null;
    const record = await this.model
      .findOneAndUpdate({ _id: id, ownerId, deletedAt: null }, { $set: { status }, $inc: { version: 1 } }, { returnDocument: 'after' })
      .lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async softDelete(ownerId: string, id: string, expectedVersion: number, deletedAt: Date, deletedBy: string): Promise<boolean> {
    if (!OBJECT_ID.test(id)) return false;
    // Pausing and marking the deletion are the same write: a deleted business can never stay active.
    const record = await this.model
      .findOneAndUpdate(
        { _id: id, ownerId, version: expectedVersion, deletedAt: null },
        { $set: { status: 'paused', deletedAt, deletedBy }, $inc: { version: 1 } },
        { returnDocument: 'after' },
      )
      .lean<Lean>();
    return Boolean(record);
  }
}
