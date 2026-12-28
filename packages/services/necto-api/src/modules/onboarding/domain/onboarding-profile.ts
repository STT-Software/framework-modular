import type { ProfileSource } from './profile-sources';

/**
 * What a user tells us right after the first login. One profile per user.
 *
 * A saved or skipped source completes the profile. The optional personal phone is unique across owners.
 */
export interface OnboardingProfile {
  /** Id of the user who owns the profile (the identity that comes from the session). */
  userId: string;
  phone: string | null;
  /** Empty until the source is saved, and also when the person skipped it. At most one since that step became single choice. */
  sources: ProfileSource[];
  /** Free text the person wrote for "other". Null unless `sources` includes "other". */
  sourceOther: string | null;
  /** When the user first saved or skipped the source. Null while the profile is incomplete. */
  completedAt: Date | null;
}
