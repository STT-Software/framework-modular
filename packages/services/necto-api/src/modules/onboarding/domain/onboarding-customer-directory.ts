import type { ProfileSource } from './profile-sources';

export interface OnboardingCustomer {
  userId: string;
  completed: boolean;
  sources: readonly ProfileSource[];
  sourceOther: string | null;
}

export abstract class OnboardingCustomerDirectory {
  abstract listForUsers(userIds: readonly string[]): Promise<OnboardingCustomer[]>;
}
