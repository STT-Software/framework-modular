import type { BusinessSupportChange } from '../../businesses/public';

export const SUPPORT_BUSINESS_ACTION_KINDS = ['contact-email', 'business-administrator', 'transfer-ownership'] as const;
export type SupportBusinessActionKind = (typeof SUPPORT_BUSINESS_ACTION_KINDS)[number];

interface ActionRequest {
  operationId: string;
  businessId: string;
  expectedVersion: number;
  reason: string;
}

export type SupportBusinessActionRequest = ActionRequest & (
  | { kind: 'contact-email'; email: string }
  | { kind: 'business-administrator'; name: string; email: string }
  | { kind: 'transfer-ownership'; newOwnerId: string; confirmName: string }
);

export interface PendingSupportBusinessAction extends ActionRequest {
  change: BusinessSupportChange;
  requestFingerprint: string;
  actorId: string;
  actorUsername: string;
  at: Date;
}

export interface SupportBusinessActionAudit {
  operationId: string;
  kind: SupportBusinessActionKind;
  businessId: string;
  businessName: string;
  from: string | null;
  to: string;
  requestFingerprint: string;
}
