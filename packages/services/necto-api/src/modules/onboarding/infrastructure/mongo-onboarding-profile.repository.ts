import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type UpdateQuery, type UpdateWithAggregationPipeline } from 'mongoose';
import { PhoneAlreadyInUseError } from '../domain/errors';
import type { OnboardingProfile } from '../domain/onboarding-profile';
import { OnboardingProfileRepository } from '../domain/onboarding-profile.repository';
import type { ProfileSource } from '../domain/profile-sources';
import { IntroViewRecord } from './intro-view.schema';
import { OnboardingProfileRecord } from './onboarding-profile.schema';

interface MongoDuplicateKeyError {
  code: number;
  keyPattern?: Record<string, unknown>;
}

function isDuplicateKeyError(error: unknown): error is MongoDuplicateKeyError {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

function toDomain(record: OnboardingProfileRecord): OnboardingProfile {
  return {
    userId: record.userId,
    phone: record.phone ?? null,
    sources: record.sources,
    sourceOther: record.sourceOther ?? null,
    completedAt: record.completedAt,
  };
}

@Injectable()
export class MongoOnboardingProfileRepository extends OnboardingProfileRepository {
  constructor(
    @InjectModel(OnboardingProfileRecord.name) private readonly model: Model<OnboardingProfileRecord>,
    @InjectModel(IntroViewRecord.name) private readonly introViews: Model<IntroViewRecord>,
  ) {
    super();
  }

  async findByUserId(userId: string): Promise<OnboardingProfile | null> {
    const record = await this.model.findOne({ userId }).lean();
    return record ? toDomain(record) : null;
  }

  savePhone(userId: string, phone: string): Promise<OnboardingProfile> {
    return this.upsert(userId, {
      $set: { phone },
      $setOnInsert: { sources: [], sourceOther: null, completedAt: null },
    });
  }

  saveSources(
    userId: string,
    sources: ProfileSource[],
    sourceOther: string | null,
    completedAt: Date,
  ): Promise<OnboardingProfile> {
    // Retain the first completion atomically, even when two tabs submit at once. Free text may start with "$".
    return this.upsert(userId, [{
      $set: {
        sources: { $literal: sources },
        sourceOther: { $literal: sourceOther },
        completedAt: { $ifNull: ['$completedAt', completedAt] },
        createdAt: { $ifNull: ['$createdAt', '$$NOW'] },
      },
    }]);
  }

  private async upsert(
    userId: string,
    update: UpdateQuery<OnboardingProfileRecord> | UpdateWithAggregationPipeline,
  ): Promise<OnboardingProfile> {
    // The survey and the phone may race to create the first profile. Retry only a collision on the owner.
    for (let attempt = 0; ; attempt++) {
      try {
        const record = await this.model
          .findOneAndUpdate({ userId }, update, {
            upsert: true, returnDocument: 'after', updatePipeline: Array.isArray(update),
          })
          .lean().orFail();
        return toDomain(record);
      } catch (error) {
        if (!isDuplicateKeyError(error) || !error.keyPattern) throw error;
        if ('phone' in error.keyPattern) throw new PhoneAlreadyInUseError();
        if (attempt >= 1 || !('userId' in error.keyPattern)) throw error;
      }
    }
  }

  async findIntroSeenAt(userId: string): Promise<Date | null> {
    const record = await this.introViews.findOne({ userId }).lean();
    return record?.seenAt ?? null;
  }

  async markIntroSeen(userId: string, seenAt: Date): Promise<void> {
    // Two marks of the same user can arrive together (two tabs): one fails on the userId index, and that is fine,
    // because the other one already saved it.
    try {
      await this.introViews.updateOne({ userId }, { $setOnInsert: { seenAt } }, { upsert: true });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }
  }
}
