import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * MongoDB record of "this user already saw the welcome intro" (collection `onboarding_intro_views`, owned by the
 * onboarding module). One document per user.
 *
 * Intro views may precede profile creation. The unique index keeps just the first view across devices.
 */
@Schema({ timestamps: true, collection: 'onboarding_intro_views' })
export class IntroViewRecord {
  @Prop({ type: String, required: true, unique: true })
  userId: string;

  /** When the user first saw the intro. Never changes after that. */
  @Prop({ type: Date, required: true })
  seenAt: Date;
}

export const IntroViewSchema = SchemaFactory.createForClass(IntroViewRecord);
