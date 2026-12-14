import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { OnboardingCustomerDirectory, type OnboardingCustomer } from '../domain/onboarding-customer-directory';
import { OnboardingProfileRecord } from './onboarding-profile.schema';

@Injectable()
export class MongoOnboardingCustomerDirectory extends OnboardingCustomerDirectory {
  constructor(@InjectModel(OnboardingProfileRecord.name) private readonly model: Model<OnboardingProfileRecord>) {
    super();
  }

  async listForUsers(userIds: readonly string[]): Promise<OnboardingCustomer[]> {
    if (userIds.length === 0) return [];
    const profiles = await this.model.find(
      { userId: { $in: userIds } }, { _id: 0, userId: 1, completedAt: 1, sources: 1, sourceOther: 1 },
    ).lean().exec();
    return profiles.map(({ userId, completedAt, sources, sourceOther }) => ({
      userId, completed: completedAt != null, sources: sources ?? [], sourceOther: sourceOther ?? null,
    }));
  }
}
