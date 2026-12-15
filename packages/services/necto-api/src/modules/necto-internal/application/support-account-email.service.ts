import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailTransport } from '../../../platform/mail/mail-transport';
import { generateCode, hmacCode, sameHmac } from '../../../platform/otp/code-hmac';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import { SuperAdminEmailSupport, type SuperAdminIdentity } from '../../auth/public';
import { BusinessSupportOperations } from '../../businesses/public';
import { EmailVerificationError, type AccountEmailRequest, type PendingAccountEmail } from '../domain/account-email-change';
import { SupportCaseRepository, type SupportCase, type SupportEvent } from '../domain/support-case';
import {
  SupportActionConflictError, SupportActionPendingError, SupportCaseNotFoundError, SupportCaseResolvedError,
} from '../domain/support-errors';
import { accountEmailMessage } from './account-email-message';
import { toCaseView } from './support-cases.service';

const cooldown = 60_000;
const locked = () => new EmailVerificationError('invalid', 'email-code-locked', 'Request a new code');
const stale = () => new EmailVerificationError('conflict', 'email-request-replaced', 'The verification request is no longer current');

@Injectable()
export class SupportAccountEmailService {
  private readonly secret: string;

  constructor(
    private readonly cases: SupportCaseRepository,
    private readonly accounts: SuperAdminEmailSupport,
    private readonly businesses: BusinessSupportOperations,
    private readonly mail: MailTransport,
    private readonly clock: Clock,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('OTP_SECRET');
  }

  private async find(id: string) {
    const record = await this.cases.findById(id);
    if (!record) throw new SupportCaseNotFoundError();
    return record;
  }

  private requireOpen(record: SupportCase) {
    if (record.status !== 'open') throw new SupportCaseResolvedError();
    if (record.pendingAction) throw new SupportActionPendingError();
  }

  private digest(record: SupportCase, request: AccountEmailRequest, code: string) {
    return hmacCode(this.secret, {
      challengeId: `${record.id}:${record.clientId}:${request.operationId}`,
      email: request.newEmail,
      purpose: 'support-super-admin-email-change',
    }, code);
  }

  async request(staff: SuperAdminIdentity, caseId: string, input: AccountEmailRequest) {
    const request = { operationId: input.operationId, newEmail: normalizeEmail(input.newEmail), reason: input.reason.trim() };
    const result = await this.cases.transaction(async () => {
      const record = await this.find(caseId);
      this.requireOpen(record);
      const previous = record.pendingEmail;
      const completed = record.history.find(event => event.emailChange?.operationId === request.operationId)?.emailChange;
      if (completed || previous?.operationId === request.operationId) {
        const target = completed?.to ?? previous?.newEmail;
        if (target !== request.newEmail || (completed?.reason ?? previous?.reason) !== request.reason) throw new SupportActionConflictError();
        return { record };
      }
      const now = this.clock.now();
      const wait = (previous?.resendAt.getTime() ?? 0) - now.getTime();
      if (wait > 0) throw new EmailVerificationError('rate-limited', 'email-resend-too-soon', 'Wait before resending', Math.ceil(wait / 1000));
      const previousEmail = await this.accounts.checkDestination(record.clientId, request.newEmail);
      let code = generateCode();
      while (previous && sameHmac(previous.codeHmac, this.digest(record, previous, code))) code = generateCode();
      const pending: PendingAccountEmail = {
        ...request, previousEmail, requestedAt: now, requestedBy: staff.id, requestedByUsername: staff.username,
        expiresAt: new Date(now.getTime() + 15 * 60_000), resendAt: new Date(now.getTime() + cooldown),
        attempts: 0, maxAttempts: 5, codeHmac: this.digest(record, request, code),
      };
      return { record: await this.cases.saveEmailChange(caseId, pending, now), code };
    });

    // A transaction can retry its callback. Only deliver once the new challenge is durable.
    if (result.code) {
      try {
        await this.mail.send({ to: request.newEmail, ...accountEmailMessage(result.code) });
      } catch {
        throw new EmailVerificationError('conflict', 'email-delivery-failed', 'Unable to send the verification email');
      }
    }
    return toCaseView(result.record);
  }

  async confirm(staff: SuperAdminIdentity, caseId: string, input: { operationId: string; code: string }) {
    const result = await this.cases.transaction(async () => {
      const record = await this.find(caseId);
      // Replaying an acknowledged command only reads the case. No code is consumed twice.
      if (record.history.some(event => event.emailChange?.operationId === input.operationId)) return record;
      this.requireOpen(record);
      const pending = record.pendingEmail;
      if (!pending || pending.operationId !== input.operationId) throw stale();
      const now = this.clock.now();
      if (pending.expiresAt <= now) throw new EmailVerificationError('invalid', 'email-code-expired', 'The verification code expired');
      if (pending.attempts >= pending.maxAttempts) throw locked();
      if (!sameHmac(pending.codeHmac, this.digest(record, pending, input.code))) {
        const attempts = pending.attempts + 1;
        await this.cases.saveEmailChange(caseId, { ...pending, attempts }, now);
        // Return the error to commit the failed attempt before throwing it to the HTTP layer.
        return attempts >= pending.maxAttempts ? locked() : new EmailVerificationError('invalid', 'email-code-invalid', 'Invalid verification code');
      }

      const { previousEmail, newEmail, operationId, reason, requestedAt, requestedBy, requestedByUsername } = pending;
      const owned = await this.businesses.listOwned(record.clientId);
      const personal = owned.filter(item => normalizeEmail(item.administrator.email) === previousEmail);
      const event: SupportEvent = {
        kind: 'account-email-change', actorId: staff.id, actorUsername: staff.username, at: now, text: reason,
        emailChange: {
          from: previousEmail, to: newEmail, operationId, reason, requestedAt, requestedBy, requestedByUsername,
          businessIds: personal.map(business => business.id),
        },
      };
      // Lock this case first. A concurrent confirmation, resend or resolution must reread its committed state.
      const updated = await this.cases.saveEmailChange(caseId, null, now, event);
      await this.accounts.update(record.clientId, previousEmail, newEmail);
      for (const business of personal) {
        await this.businesses.apply({
          operationId: `account-email:${caseId}:${operationId}:${business.id}`,
          businessId: business.id, expectedVersion: business.version, expectedOwnerId: record.clientId,
          change: { kind: 'business-administrator', name: business.administrator.name, email: newEmail },
        });
      }
      return updated;
    });
    if (result instanceof EmailVerificationError) throw result;
    return toCaseView(result);
  }
}
