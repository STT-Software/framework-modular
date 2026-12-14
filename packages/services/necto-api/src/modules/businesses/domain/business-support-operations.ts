import type { BossInput } from './business';

export type BusinessSupportChange =
  | { kind: 'contact-email'; email: string }
  | ({ kind: 'business-administrator' } & BossInput)
  | { kind: 'transfer-ownership'; previousOwnerEmail: string; newOwner: BossInput & { id: string } };

export interface BusinessSupportSnapshot {
  id: string;
  ownerId: string;
  name: string;
  active: boolean;
  version: number;
  contactEmail: string | null;
  administrator: BossInput;
}

export interface BusinessSupportOperation {
  operationId: string;
  businessId: string;
  expectedOwnerId: string;
  expectedVersion: number;
  change: BusinessSupportChange;
}

export interface BusinessSupportReceipt {
  operationId: string;
  kind: BusinessSupportChange['kind'];
  before: BusinessSupportSnapshot;
  after: BusinessSupportSnapshot;
  appliedAt: Date;
}

/** Narrow business operations for server-authorized staff. Callers authorize access and resolve account identities. */
export abstract class BusinessSupportOperations {
  abstract listOwned(ownerId: string): Promise<BusinessSupportSnapshot[]>;
  abstract inspect(businessId: string): Promise<BusinessSupportSnapshot | null>;
  abstract apply(input: BusinessSupportOperation): Promise<BusinessSupportReceipt>;
}
