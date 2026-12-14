import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { BusinessSupportReceipt, BusinessSupportSnapshot } from '../domain/business-support-operations';
import type { BossInput } from '../domain/business';
import type { StoredBusinessSupportReceipt } from '../domain/business.repository';
import { BUSINESS_CATEGORY_IDS, BUSINESS_MODULE_IDS, type BusinessCategoryId, type BusinessModuleId } from '../domain/catalog';

@Schema({ _id: false })
export class BossRecord {
  @Prop({ type: String, required: true })
  assignmentId: string;

  @Prop({ type: String, required: true, trim: true })
  name: string;

  /** Normalized: trimmed and lowercase. */
  @Prop({ type: String, required: true })
  email: string;

  @Prop({ type: Date, required: true })
  assignedAt: Date;
}
const BossRecordSchema = SchemaFactory.createForClass(BossRecord);

@Schema({ _id: false })
export class RevokedBossRecord extends BossRecord {
  @Prop({ type: Date, required: true })
  revokedAt: Date;
}
const RevokedBossRecordSchema = SchemaFactory.createForClass(RevokedBossRecord);

@Schema({ _id: false })
class BusinessSupportAdministratorRecord implements BossInput {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  email: string;
}
const BusinessSupportAdministratorSchema = SchemaFactory.createForClass(BusinessSupportAdministratorRecord);

@Schema({ _id: false })
class BusinessSupportSnapshotRecord implements BusinessSupportSnapshot {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: true })
  ownerId: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: Boolean, required: true })
  active: boolean;

  @Prop({ type: Number, required: true })
  version: number;

  @Prop({ type: String, default: null })
  contactEmail: string | null;

  @Prop({ type: BusinessSupportAdministratorSchema, required: true })
  administrator: BossInput;
}
const BusinessSupportSnapshotSchema = SchemaFactory.createForClass(BusinessSupportSnapshotRecord);

@Schema({ _id: false })
class BusinessSupportReceiptRecord implements StoredBusinessSupportReceipt {
  @Prop({ type: String, required: true })
  operationId: string;

  @Prop({ type: String, required: true })
  kind: BusinessSupportReceipt['kind'];

  @Prop({ type: BusinessSupportSnapshotSchema, required: true })
  before: BusinessSupportSnapshot;

  @Prop({ type: BusinessSupportSnapshotSchema, required: true })
  after: BusinessSupportSnapshot;

  @Prop({ type: Date, required: true })
  appliedAt: Date;

  @Prop({ type: String, required: true })
  fingerprint: string;
}
const BusinessSupportReceiptSchema = SchemaFactory.createForClass(BusinessSupportReceiptRecord);

/**
 * MongoDB record of a business (collection `businesses`, owned by the businesses module).
 *
 * The current boss is a subdocument of the business, so creating or replacing it is one atomic write
 * (MongoDB here has no multi-document transactions, so nothing is split across collections).
 * Names, tax ids and phones are NOT unique: two branches of the same company may share them.
 */
@Schema({ timestamps: true, collection: 'businesses' })
export class BusinessRecord {
  /** Id of the super admin who owns the business (the "sub" of their session). */
  @Prop({ type: String, required: true })
  ownerId: string;

  @Prop({ type: String, required: true, trim: true })
  name: string;

  @Prop({ type: String, default: null })
  legalName: string | null;

  @Prop({ type: String, default: null })
  taxId: string | null;

  @Prop({ type: String, default: null })
  phone: string | null;

  @Prop({ type: String, default: null })
  address: string | null;

  @Prop({ type: String, default: null })
  supportEmail: string | null;

  @Prop({ type: String, default: null })
  website: string | null;

  @Prop({ type: String, required: true, enum: BUSINESS_CATEGORY_IDS })
  category: BusinessCategoryId;

  @Prop({ type: String, default: null })
  categoryOther: string | null;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: String, required: true })
  timezone: string;

  @Prop({ type: [String], enum: BUSINESS_MODULE_IDS, default: [] })
  modules: BusinessModuleId[];

  @Prop({ type: String, required: true, enum: ['active', 'paused'], default: 'active' })
  status: 'active' | 'paused';

  @Prop({ type: BossRecordSchema, required: true })
  boss: BossRecord;

  /** Bosses that were replaced, oldest first. */
  @Prop({ type: [RevokedBossRecordSchema], default: [] })
  bossHistory: RevokedBossRecord[];

  @Prop({ type: Number, required: true, default: 1 })
  version: number;

  /**
   * Soft delete: a deleted business keeps its document for audit but is invisible to every read and
   * write of live businesses. `null` (and a missing field, in old documents) means "not deleted".
   */
  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  /** Id of the super admin who deleted it. */
  @Prop({ type: String, default: null })
  deletedBy: string | null;

  /** Legacy owner-scoped creation key. Transfers move this slot into a reserved namespace. Never exposed. */
  @Prop({ type: String, required: true })
  idempotencyKey: string;

  /** The creation identity remains attached to the original request even after transfers. */
  @Prop({ type: String })
  creationOwnerId?: string;

  @Prop({ type: String })
  creationIdempotencyKey?: string;

  @Prop({ type: String, required: true })
  fingerprint: string;

  @Prop({ type: [BusinessSupportReceiptSchema], default: [], select: false })
  supportReceipts: StoredBusinessSupportReceipt[];

  createdAt: Date;
  updatedAt: Date;
}

export const BusinessSchema = SchemaFactory.createForClass(BusinessRecord);

// The same owner cannot create the same business twice with the same key, even with two requests at once.
BusinessSchema.index({ ownerId: 1, idempotencyKey: 1 }, { unique: true });
BusinessSchema.index({ creationOwnerId: 1, creationIdempotencyKey: 1 }, {
  unique: true,
  partialFilterExpression: { creationOwnerId: { $type: 'string' }, creationIdempotencyKey: { $type: 'string' } },
});
// The owner's directory: newest first, optionally narrowed by status and category.
BusinessSchema.index({ ownerId: 1, createdAt: -1 });
BusinessSchema.index({ ownerId: 1, status: 1, category: 1 });
// The owner's directory of live businesses (every query filters by `deletedAt: null`).
BusinessSchema.index({ ownerId: 1, deletedAt: 1, createdAt: -1 });
// Which businesses can the person with this email administer? (business-access sign-in)
BusinessSchema.index({ 'boss.email': 1, status: 1 });
