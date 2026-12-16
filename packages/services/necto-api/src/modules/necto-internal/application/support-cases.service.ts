import { Injectable } from '@nestjs/common';
import { SuperAdminDirectory, type SuperAdminIdentity } from '../../auth/public';
import { Clock } from '../../../platform/time/clock';
import {
  SupportCaseRepository,
  type OpenSupportCase,
  type SupportCase,
  type SupportEvent,
  type SupportEventKind,
} from '../domain/support-case';
import { SupportActionPendingError, SupportCaseNotFoundError, SupportCaseResolvedError, SupportClientNotFoundError } from '../domain/support-errors';

export function toCaseView(supportCase: SupportCase) {
  const { id, clientId, type, subject, status, createdAt, updatedAt, history, pendingAction, pendingEmail } = supportCase;
  return {
    id, clientId, type, subject, status, createdAt, updatedAt,
    history: history.map(({ kind, at, actorUsername, text, action, emailChange }) => ({
      kind, at, actorUsername, text,
      ...(emailChange && {
        emailChange: {
          from: emailChange.from, to: emailChange.to, reason: emailChange.reason, operationId: emailChange.operationId,
          requestedAt: emailChange.requestedAt, requestedByUsername: emailChange.requestedByUsername, businessIds: emailChange.businessIds,
        },
      }),
      ...(action && {
        action: {
          operationId: action.operationId, kind: action.kind, businessId: action.businessId,
          businessName: action.businessName, from: action.from, to: action.to,
        },
      }),
    })),
    pendingEmail: pendingEmail ? {
      operationId: pendingEmail.operationId, newEmail: pendingEmail.newEmail, previousEmail: pendingEmail.previousEmail,
      reason: pendingEmail.reason, requestedAt: pendingEmail.requestedAt, requestedByUsername: pendingEmail.requestedByUsername,
      expiresAt: pendingEmail.expiresAt, resendAt: pendingEmail.resendAt,
      attemptsLeft: pendingEmail.maxAttempts - pendingEmail.attempts,
    } : null,
    pendingAction: pendingAction ? {
      operationId: pendingAction.operationId, kind: pendingAction.change.kind, businessId: pendingAction.businessId, at: pendingAction.at,
    } : null,
  };
}

@Injectable()
export class SupportCasesService {
  constructor(
    private readonly cases: SupportCaseRepository,
    private readonly accounts: SuperAdminDirectory,
    private readonly clock: Clock,
  ) {}

  async list() {
    return (await this.cases.list()).map(toCaseView);
  }

  async open(staff: SuperAdminIdentity, { clientId, type, subject, note }: OpenSupportCase) {
    const client = await this.accounts.findById(clientId);
    if (!client) throw new SupportClientNotFoundError();
    const event = this.event(staff, 'opened', note);
    const supportCase = await this.cases.create({
      clientId: client.id,
      type,
      subject,
      status: 'open',
      createdAt: event.at,
      updatedAt: event.at,
      history: [event],
    });
    return toCaseView(supportCase);
  }

  async addNote(staff: SuperAdminIdentity, id: string, note: string) {
    const supportCase = await this.cases.updateOpen(id, this.event(staff, 'note', note), 'open');
    if (supportCase) return toCaseView(supportCase);
    if (!(await this.cases.findById(id))) throw new SupportCaseNotFoundError();
    throw new SupportCaseResolvedError();
  }

  async resolve(staff: SuperAdminIdentity, id: string) {
    const supportCase = await this.cases.updateOpen(id, this.event(staff, 'resolved', ''), 'resolved')
      ?? await this.cases.findById(id);
    if (!supportCase) throw new SupportCaseNotFoundError();
    if (supportCase.status === 'open') throw new SupportActionPendingError();
    return toCaseView(supportCase);
  }

  private event(staff: SuperAdminIdentity, kind: SupportEventKind, text: string): SupportEvent {
    return { kind, text, at: this.clock.now(), actorId: staff.id, actorUsername: staff.username };
  }
}
