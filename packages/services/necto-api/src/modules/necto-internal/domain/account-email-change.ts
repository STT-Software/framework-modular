import { DomainError } from '../../../platform/errors/domain-error';

export interface AccountEmailRequest {
  operationId: string;
  newEmail: string;
  reason: string;
}

export interface PendingAccountEmail extends AccountEmailRequest {
  previousEmail: string;
  codeHmac: string;
  requestedBy: string;
  requestedByUsername: string;
  requestedAt: Date;
  expiresAt: Date;
  resendAt: Date;
  attempts: number;
  maxAttempts: number;
}

export interface AccountEmailAudit {
  operationId: string;
  from: string;
  to: string;
  reason: string;
  requestedAt: Date;
  requestedBy: string;
  requestedByUsername: string;
  businessIds: string[];
}

export class EmailVerificationError extends DomainError {
  constructor(
    readonly kind: 'invalid' | 'conflict' | 'rate-limited',
    readonly code: string,
    message: string,
    override readonly retryAfterSeconds?: number,
  ) { super(message); }
}
