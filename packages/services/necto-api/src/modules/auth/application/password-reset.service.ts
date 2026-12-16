import { createHmac, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { generateCode, hmacCode, sameHmac } from '../../../platform/otp/code-hmac';
import { Clock } from '../../../platform/time/clock';
import { InvalidPasswordResetError } from '../domain/errors';
import { PasswordResetRepository } from '../domain/password-reset.repository';
import { RegistrationPolicy } from '../domain/registration-policy';
import { SuperAdminRepository } from '../domain/super-admin.repository';
import { hashPassword } from './password';
import { RegistrationMailer } from './registration-mailer';

const PURPOSE = 'super-admin-password-reset';
const HOUR = 3_600_000;
const MAX_SENDS = 5;
const MAX_ATTEMPTS = 5;

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly accounts: SuperAdminRepository,
    private readonly resets: PasswordResetRepository,
    private readonly policy: RegistrationPolicy,
    private readonly mailer: RegistrationMailer,
    private readonly clock: Clock,
  ) {}

  private key(email: string) {
    return createHmac('sha256', this.policy.secret).update(`${PURPOSE}|${email}`).digest('hex');
  }

  private digest(email: string, challengeId: string, code: string) {
    return hmacCode(this.policy.secret, { email, challengeId, purpose: PURPOSE }, code);
  }

  async request(email: string) {
    const accepted = {
      expiresInSeconds: this.policy.ttlMs / 1000,
      resendCooldownSeconds: this.policy.resendCooldownMs / 1000,
    };
    const key = this.key(email);
    const [account, previous] = await Promise.all([this.accounts.findByIdentifier(email), this.resets.find(key)]);
    const now = this.clock.now();
    const sentAt = previous?.sentAt.filter((date) => date.getTime() > now.getTime() - HOUR) ?? [];
    const last = sentAt.at(-1);
    if (sentAt.length >= MAX_SENDS || (last && now.getTime() - last.getTime() < this.policy.resendCooldownMs)) {
      return accepted;
    }

    const challengeId = randomUUID();
    let code = generateCode();
    while (previous && sameHmac(previous.codeHmac, this.digest(email, previous.challengeId, code))) {
      code = generateCode();
    }
    const accountId = account && account.enabled !== false ? account.id : null;
    const issued = await this.resets.issue({
      key, challengeId, accountId,
      codeHmac: this.digest(email, challengeId, code),
      attempts: 0,
      consumed: false,
      sentAt: [...sentAt, now],
      expiresAt: new Date(now.getTime() + this.policy.ttlMs),
      purgeAt: new Date(now.getTime() + Math.max(HOUR, this.policy.ttlMs)),
    }, previous?.challengeId);
    if (issued && accountId) this.mailer.dispatchReset({ email, code });
    return accepted;
  }

  async confirm({ email, code, newPassword }: { email: string; code: string; newPassword: string }) {
    const reset = await this.resets.reserveAttempt(this.key(email), this.clock.now(), MAX_ATTEMPTS);
    const digest = this.digest(email, reset?.challengeId ?? '', code);
    if (!sameHmac(reset?.codeHmac ?? '0'.repeat(64), digest) || !reset?.accountId) {
      throw new InvalidPasswordResetError();
    }

    const accountId = reset.accountId;
    const passwordHash = await hashPassword(newPassword);
    await this.resets.consume(reset, () => this.clock.now(), async () => {
      if (!await this.accounts.updatePasswordHash(accountId, email, passwordHash)) {
        throw new InvalidPasswordResetError();
      }
    });
    return { updated: true };
  }
}
