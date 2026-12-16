import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { AccountEmailAudit, PendingAccountEmail } from '../domain/account-email-change';
import type { BusinessSupportChange } from '../../businesses/public';
import { SUPPORT_BUSINESS_ACTION_KINDS } from '../domain/support-business-action';
import type { PendingSupportBusinessAction, SupportBusinessActionAudit, SupportBusinessActionKind } from '../domain/support-business-action';
import { SUPPORT_CASE_STATUSES, SUPPORT_CASE_TYPES, SUPPORT_EVENT_KINDS } from '../domain/support-case';
import type { SupportCaseStatus, SupportCaseType, SupportEvent, SupportEventKind } from '../domain/support-case';

@Schema({ _id: false })
class SupportBusinessActionAuditRecord implements SupportBusinessActionAudit {
  @Prop({ type: String, required: true })
  operationId: string;

  @Prop({ type: String, enum: SUPPORT_BUSINESS_ACTION_KINDS, required: true })
  kind: SupportBusinessActionKind;

  @Prop({ type: String, required: true })
  businessId: string;

  @Prop({ type: String, required: true })
  businessName: string;

  @Prop({ type: String, default: null })
  from: string | null;

  @Prop({ type: String, required: true })
  to: string;

  @Prop({ type: String, required: true })
  requestFingerprint: string;
}

const SupportBusinessActionAuditSchema = SchemaFactory.createForClass(SupportBusinessActionAuditRecord);

@Schema({ _id: false })
class PendingSupportBusinessActionRecord implements PendingSupportBusinessAction {
  @Prop({ type: String, required: true })
  operationId: string;

  @Prop({ type: String, required: true })
  businessId: string;

  @Prop({ type: Number, required: true })
  expectedVersion: number;

  @Prop({ type: String, required: true })
  reason: string;

  @Prop({ type: Object, required: true })
  change: BusinessSupportChange;

  @Prop({ type: String, required: true })
  requestFingerprint: string;

  @Prop({ type: String, required: true })
  actorId: string;

  @Prop({ type: String, required: true })
  actorUsername: string;

  @Prop({ type: Date, required: true })
  at: Date;
}

const PendingSupportBusinessActionSchema = SchemaFactory.createForClass(PendingSupportBusinessActionRecord);

@Schema({ _id: false })
class SupportEventRecord implements SupportEvent {
  @Prop({ type: String, required: true, enum: SUPPORT_EVENT_KINDS })
  kind: SupportEventKind;

  @Prop({ type: Date, required: true })
  at: Date;

  @Prop({ type: String, required: true })
  actorId: string;

  @Prop({ type: String, required: true })
  actorUsername: string;

  @Prop({ type: String, default: '' })
  text: string;

  @Prop({ type: Object })
  emailChange?: AccountEmailAudit;

  @Prop({ type: SupportBusinessActionAuditSchema })
  action?: SupportBusinessActionAudit;
}

const SupportEventSchema = SchemaFactory.createForClass(SupportEventRecord);

@Schema({ collection: 'necto_support_cases' })
export class SupportCaseRecord {
  @Prop({ type: String, required: true, immutable: true })
  clientId: string;

  @Prop({ type: String, required: true, enum: SUPPORT_CASE_TYPES, immutable: true })
  type: SupportCaseType;

  @Prop({ type: String, required: true, immutable: true })
  subject: string;

  @Prop({ type: String, required: true, enum: SUPPORT_CASE_STATUSES })
  status: SupportCaseStatus;

  @Prop({ type: Date, required: true, immutable: true })
  createdAt: Date;

  @Prop({ type: Date, required: true })
  updatedAt: Date;

  @Prop({ type: [SupportEventSchema], required: true })
  history: SupportEventRecord[];

  @Prop({ type: Object })
  pendingEmail?: PendingAccountEmail | null;

  @Prop({ type: PendingSupportBusinessActionSchema })
  pendingAction?: PendingSupportBusinessAction | null;
}

export const SupportCaseSchema = SchemaFactory.createForClass(SupportCaseRecord);
SupportCaseSchema.index({ updatedAt: -1, _id: -1 });
