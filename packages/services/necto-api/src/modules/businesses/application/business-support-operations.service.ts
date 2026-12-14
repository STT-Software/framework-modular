import { Injectable } from '@nestjs/common';
import { EventBus } from '../../../platform/events/event-bus';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import type { Business } from '../domain/business';
import {
  BusinessSupportOperations,
  type BusinessSupportChange,
  type BusinessSupportOperation,
  type BusinessSupportReceipt,
  type BusinessSupportSnapshot,
} from '../domain/business-support-operations';
import { BusinessRepository, type BusinessSupportPatch } from '../domain/business.repository';
import { SupportBusinessChangedError, SupportBusinessNotFoundError, SupportBusinessOperationReusedError } from '../domain/errors';
import { announceBoss, newBossAssignment, planBossChange } from './boss-assignment';
import { fingerprintOf } from './fingerprint';

function snapshot(business: Business): BusinessSupportSnapshot {
  return {
    id: business.id,
    ownerId: business.ownerId,
    name: business.name,
    active: business.status === 'active',
    version: business.version,
    contactEmail: business.supportEmail ?? null,
    administrator: { name: business.boss.name, email: business.boss.email },
  };
}

function planPatch(business: Business, change: BusinessSupportChange, at: Date): BusinessSupportPatch {
  switch (change.kind) {
    case 'contact-email':
      return { supportEmail: normalizeEmail(change.email) };
    case 'business-administrator':
      return planBossChange(business.boss, change, at);
    case 'transfer-ownership': {
      if (change.newOwner.id === business.ownerId) throw new SupportBusinessChangedError();
      const stillSelfAdministered = normalizeEmail(business.boss.email) === normalizeEmail(change.previousOwnerEmail);
      return {
        ownerId: change.newOwner.id,
        // Rotate the assignment even when the delegate remains the same, so a previous owner's temporary
        // credentials cannot become valid again if ownership is later transferred back.
        boss: newBossAssignment(stillSelfAdministered ? change.newOwner : business.boss, at),
        revokedBoss: { ...business.boss, revokedAt: at },
      };
    }
  }
}

@Injectable()
export class BusinessSupportOperationsService extends BusinessSupportOperations {
  constructor(
    private readonly businesses: BusinessRepository,
    private readonly events: EventBus,
    private readonly clock: Clock,
  ) { super(); }

  listOwned(ownerId: string): Promise<BusinessSupportSnapshot[]> {
    return this.businesses.listSupportOwned(ownerId);
  }

  async inspect(businessId: string): Promise<BusinessSupportSnapshot | null> {
    const business = await this.businesses.findById(businessId);
    return business && snapshot(business);
  }

  async apply(input: BusinessSupportOperation): Promise<BusinessSupportReceipt> {
    const { operationId, businessId, expectedOwnerId, expectedVersion, change } = input;
    const fingerprint = fingerprintOf(input);
    const completed = await this.readReceipt(businessId, operationId, fingerprint);
    if (completed) return completed;

    const business = await this.businesses.findOwned(expectedOwnerId, businessId);
    if (!business || business.version !== expectedVersion) {
      // Another request may have committed this operation between our receipt and business reads.
      const replay = await this.readReceipt(businessId, operationId, fingerprint);
      if (replay) return replay;
      if (!business) throw new SupportBusinessNotFoundError();
      throw new SupportBusinessChangedError();
    }

    const appliedAt = this.clock.now();
    const patch = planPatch(business, change, appliedAt);
    const receipt: BusinessSupportReceipt = {
      operationId,
      kind: change.kind,
      before: snapshot(business),
      after: snapshot({ ...business, ...patch, version: expectedVersion + 1 }),
      appliedAt,
    };
    const updated = await this.businesses.applySupportPatch(patch, { ...receipt, fingerprint });
    if (!updated) {
      const replay = await this.readReceipt(businessId, operationId, fingerprint);
      if (replay) return replay;
      throw new SupportBusinessChangedError();
    }

    if (patch.revokedBoss) {
      await announceBoss(this.events, updated, patch.revokedBoss.assignmentId, updated.boss.email !== business.boss.email);
    }
    return receipt;
  }

  private async readReceipt(businessId: string, operationId: string, fingerprint: string): Promise<BusinessSupportReceipt | null> {
    const stored = await this.businesses.findSupportReceipt(businessId, operationId);
    if (!stored) return null;
    if (stored.fingerprint !== fingerprint) throw new SupportBusinessOperationReusedError();
    const { fingerprint: _fingerprint, ...receipt } = stored;
    return receipt;
  }
}
