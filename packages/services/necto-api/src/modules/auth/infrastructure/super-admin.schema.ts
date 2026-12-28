import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { IDENTITY_DOCUMENT_TYPES, type IdentityDocumentType } from '../domain/super-admin';

/**
 * MongoDB record of a super admin (collection `super_admins`, owned by the auth module).
 *
 * The unique indexes make MongoDB reject duplicates even when two registrations
 * arrive at the same time (it does not rely on a previous query).
 */
@Schema({ timestamps: true, collection: 'super_admins' })
export class SuperAdminRecord {
  @Prop({ type: String, required: true, unique: true, trim: true, lowercase: true })
  username: string;

  @Prop({ type: String, required: true, unique: true, trim: true, lowercase: true })
  email: string;

  @Prop({ type: String, required: true })
  passwordHash: string;

  @Prop({ type: Boolean, default: true })
  enabled: boolean;

  @Prop({ type: String, enum: IDENTITY_DOCUMENT_TYPES })
  identityDocumentType?: IdentityDocumentType;

  @Prop({ type: String, trim: true })
  identityDocument?: string;

  @Prop({ type: Date, required: true })
  termsAcceptedAt: Date;

  createdAt: Date;
}

export type SuperAdminRecordDocument = HydratedDocument<SuperAdminRecord>;
export const SuperAdminSchema = SchemaFactory.createForClass(SuperAdminRecord);

// The same number can exist under two different types (a CC and a passport can match).
export const IDENTITY_DOCUMENT_INDEX = {
  key: { identityDocumentType: 1, identityDocument: 1 },
  options: {
    name: 'unique_identity_document_when_present',
    unique: true,
    partialFilterExpression: { identityDocumentType: { $type: 'string' }, identityDocument: { $type: 'string' } },
  },
} as const;
SuperAdminSchema.index(IDENTITY_DOCUMENT_INDEX.key, IDENTITY_DOCUMENT_INDEX.options);
