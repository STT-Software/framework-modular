export interface PasswordReset {
  /** Keyed digest of the normalized email. Unknown addresses follow the same path. */
  key: string;
  challengeId: string;
  accountId: string | null;
  codeHmac: string;
  attempts: number;
  consumed: boolean;
  sentAt: Date[];
  expiresAt: Date;
  purgeAt: Date;
}

export abstract class PasswordResetRepository {
  abstract find(key: string): Promise<PasswordReset | null>;
  /** Only the first concurrent writer may rotate the challenge. */
  abstract issue(reset: PasswordReset, previousId?: string): Promise<boolean>;
  abstract reserveAttempt(key: string, now: Date, limit: number): Promise<PasswordReset | null>;
  /** Consume and update the account in a single transaction. */
  abstract consume(reset: PasswordReset, now: () => Date, update: () => Promise<void>): Promise<void>;
}
