import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { PasswordReset } from '../domain/password-reset.repository';

@Schema({ collection: 'super_admin_password_resets', versionKey: false })
export class PasswordResetRecord implements PasswordReset {
  @Prop({ type: String, unique: true, required: true })
  key: string;

  @Prop({ type: String, required: true })
  challengeId: string;

  @Prop({ type: String, default: null })
  accountId: string | null;

  @Prop({ type: String, required: true })
  codeHmac: string;

  @Prop({ type: Number, required: true })
  attempts: number;

  @Prop({ type: Boolean, required: true })
  consumed: boolean;

  @Prop({ type: [Date], required: true })
  sentAt: Date[];

  @Prop({ type: Date, required: true })
  expiresAt: Date;

  @Prop({ type: Date, required: true })
  purgeAt: Date;
}

export const PasswordResetSchema = SchemaFactory.createForClass(PasswordResetRecord);
PasswordResetSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
