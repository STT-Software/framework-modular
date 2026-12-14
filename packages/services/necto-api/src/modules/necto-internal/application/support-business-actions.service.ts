import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { SuperAdminDirectory, type SuperAdminIdentity } from '../../auth/public';
import { BusinessSupportOperations, type BusinessSupportChange, type BusinessSupportReceipt } from '../../businesses/public';
import { DomainError } from '../../../platform/errors/domain-error';
import { Clock } from '../../../platform/time/clock';
import type { PendingSupportBusinessAction, SupportBusinessActionRequest } from '../domain/support-business-action';
import { SupportCaseRepository, type SupportCase, type SupportEvent } from '../domain/support-case';
import {
  SupportActionConflictError,
  SupportActionNotFoundError,
  SupportActionPendingError,
  SupportBusinessChangedError,
  SupportBusinessConfirmationError,
  SupportBusinessNotFoundError,
  SupportCaseNotFoundError,
  SupportCaseResolvedError,
  SupportClientNotFoundError,
  SupportOwnerNotFoundError,
  SupportSameOwnerError,
} from '../domain/support-errors';
import { toCaseView } from './support-cases.service';

const REJECTED_ACTION_CODES = new Set(['support-business-not-found', 'support-business-changed', 'support-business-operation-reused']);

function fingerprintOf(request: SupportBusinessActionRequest): string {
  const fields = [request.kind, request.businessId, request.expectedVersion, request.reason];
  switch (request.kind) {
    case 'contact-email': fields.push(request.email); break;
    case 'business-administrator': fields.push(request.name, request.email); break;
    case 'transfer-ownership': fields.push(request.newOwnerId, request.confirmName); break;
  }
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

function completedAction(supportCase: SupportCase, operationId: string) {
  return supportCase.history.find(({ action }) => action?.operationId === operationId)?.action;
}

function auditValues(change: BusinessSupportChange, receipt: BusinessSupportReceipt): { from: string | null; to: string } {
  const { before, after } = receipt;
  switch (change.kind) {
    case 'contact-email': return { from: before.contactEmail, to: change.email };
    case 'business-administrator': return {
      from: `${before.administrator.name} (${before.administrator.email})`,
      to: `${after.administrator.name} (${after.administrator.email})`,
    };
    case 'transfer-ownership': return { from: change.previousOwnerEmail, to: change.newOwner.email };
  }
}

@Injectable()
export class SupportBusinessActionsService {
  constructor(
    private readonly cases: SupportCaseRepository,
    private readonly businesses: BusinessSupportOperations,
    private readonly accounts: SuperAdminDirectory,
    private readonly clock: Clock,
  ) {}

  async listBusinesses(caseId: string) {
    const supportCase = await this.requireCase(caseId);
    const businesses = await this.businesses.listOwned(supportCase.clientId);
    return { businesses: businesses.map(({ id, name, active, version, contactEmail, administrator }) => ({
      id, name, active, version, contactEmail, administrator,
    })) };
  }

  async execute(staff: SuperAdminIdentity, caseId: string, request: SupportBusinessActionRequest) {
    const original = await this.requireCase(caseId);
    const requestFingerprint = fingerprintOf(request);
    const previous = await this.replay(original, request.operationId, requestFingerprint);
    if (previous) return toCaseView(previous);
    if (original.status !== 'open') throw new SupportCaseResolvedError();

    const business = await this.businesses.inspect(request.businessId);
    if (!business || business.ownerId !== original.clientId) {
      return this.recoverOrReject(original.id, request.operationId, requestFingerprint, new SupportBusinessNotFoundError());
    }
    if (business.version !== request.expectedVersion) {
      return this.recoverOrReject(original.id, request.operationId, requestFingerprint, new SupportBusinessChangedError());
    }
    const change = await this.toChange(original.clientId, business.name, request);
    const action: PendingSupportBusinessAction = {
      operationId: request.operationId, businessId: business.id, expectedVersion: business.version, reason: request.reason,
      change, requestFingerprint, actorId: staff.id, actorUsername: staff.username, at: this.clock.now(),
    };

    // Reserve before the business write so resolving the case and starting its action cannot race.
    const reserved = await this.cases.reserveAction(original.id, action);
    if (reserved) return toCaseView(await this.finish(reserved, action));

    return this.recoverOrReject(original.id, request.operationId, requestFingerprint, new SupportBusinessChangedError());
  }

  async retry(caseId: string, operationId: string) {
    const current = await this.requireCase(caseId);
    const previous = await this.replay(current, operationId);
    if (!previous) throw new SupportActionNotFoundError();
    return toCaseView(previous);
  }

  private async recoverOrReject(caseId: string, operationId: string, fingerprint: string, error: DomainError) {
    const current = await this.requireCase(caseId);
    const replay = await this.replay(current, operationId, fingerprint);
    if (replay) return toCaseView(replay);
    if (current.status !== 'open') throw new SupportCaseResolvedError();
    throw error;
  }

  private async replay(supportCase: SupportCase, operationId: string, requestFingerprint?: string) {
    const completed = completedAction(supportCase, operationId);
    if (completed) {
      if (requestFingerprint && completed.requestFingerprint !== requestFingerprint) throw new SupportActionConflictError();
      return supportCase;
    }
    const pending = supportCase.pendingAction;
    if (!pending) return null;
    if (pending.operationId !== operationId) throw new SupportActionPendingError();
    if (requestFingerprint && pending.requestFingerprint !== requestFingerprint) throw new SupportActionConflictError();
    return this.finish(supportCase, pending);
  }

  private async finish(supportCase: SupportCase, action: PendingSupportBusinessAction): Promise<SupportCase> {
    let receipt: BusinessSupportReceipt;
    try {
      // The business stores this receipt with the actual mutation. A replay after an interrupted case write returns it.
      receipt = await this.businesses.apply({
        operationId: `${supportCase.id}:${action.operationId}`, businessId: action.businessId,
        expectedOwnerId: supportCase.clientId, expectedVersion: action.expectedVersion, change: action.change,
      });
    } catch (error) {
      if (error instanceof DomainError && error.code && REJECTED_ACTION_CODES.has(error.code)) {
        await this.cases.releaseAction(supportCase.id, action);
      }
      throw error;
    }
    const event: SupportEvent = {
      kind: 'business-action', at: receipt.appliedAt, actorId: action.actorId, actorUsername: action.actorUsername, text: action.reason,
      action: {
        operationId: action.operationId, kind: action.change.kind, businessId: action.businessId, businessName: receipt.after.name,
        requestFingerprint: action.requestFingerprint, ...auditValues(action.change, receipt),
      },
    };
    const updated = await this.cases.completeAction(supportCase.id, action, event);
    if (updated) return updated;
    const current = await this.requireCase(supportCase.id);
    if (completedAction(current, action.operationId)) return current;
    throw new SupportActionPendingError();
  }

  private async requireCase(id: string): Promise<SupportCase> {
    const supportCase = await this.cases.findById(id);
    if (!supportCase) throw new SupportCaseNotFoundError();
    return supportCase;
  }

  private async toChange(clientId: string, businessName: string, request: SupportBusinessActionRequest): Promise<BusinessSupportChange> {
    switch (request.kind) {
      case 'contact-email': return { kind: request.kind, email: request.email };
      case 'business-administrator': return { kind: request.kind, name: request.name, email: request.email };
      case 'transfer-ownership': {
        if (request.confirmName !== businessName) throw new SupportBusinessConfirmationError();
        if (request.newOwnerId === clientId) throw new SupportSameOwnerError();
        const [previous, next] = await Promise.all([this.accounts.findById(clientId), this.accounts.findById(request.newOwnerId)]);
        if (!previous) throw new SupportClientNotFoundError();
        if (!next) throw new SupportOwnerNotFoundError();
        return {
          kind: request.kind, previousOwnerEmail: previous.email,
          newOwner: { id: next.id, name: next.username, email: next.email },
        };
      }
    }
  }
}
