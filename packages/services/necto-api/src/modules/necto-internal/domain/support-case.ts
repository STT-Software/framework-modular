import type { PendingAccountEmail, AccountEmailAudit } from './account-email-change';
import type { PendingSupportBusinessAction, SupportBusinessActionAudit } from './support-business-action';

export const SUPPORT_CASE_TYPES = ['general', 'access'] as const;
export type SupportCaseType = (typeof SUPPORT_CASE_TYPES)[number];

export const SUPPORT_CASE_STATUSES = ['open', 'resolved'] as const;
export type SupportCaseStatus = (typeof SUPPORT_CASE_STATUSES)[number];

export const SUPPORT_EVENT_KINDS = ['opened', 'note', 'resolved', 'business-action', 'account-email-change'] as const;
export type SupportEventKind = (typeof SUPPORT_EVENT_KINDS)[number];

export interface SupportEvent {
  kind: SupportEventKind;
  at: Date;
  actorId: string;
  actorUsername: string;
  text: string;
  action?: SupportBusinessActionAudit;
  emailChange?: AccountEmailAudit;
}

export interface SupportCase {
  id: string;
  clientId: string;
  type: SupportCaseType;
  subject: string;
  status: SupportCaseStatus;
  createdAt: Date;
  updatedAt: Date;
  history: SupportEvent[];
  pendingEmail?: PendingAccountEmail | null;
  pendingAction?: PendingSupportBusinessAction | null;
}

export interface OpenSupportCase {
  clientId: string;
  type: SupportCaseType;
  subject: string;
  note: string;
}

export abstract class SupportCaseRepository {
  abstract transaction<T>(work: () => Promise<T>): Promise<T>;
  abstract saveEmailChange(id: string, pending: PendingAccountEmail | null, at: Date, event?: SupportEvent): Promise<SupportCase>;
  abstract list(): Promise<SupportCase[]>;
  abstract findById(id: string): Promise<SupportCase | null>;
  abstract create(input: Omit<SupportCase, 'id'>): Promise<SupportCase>;
  abstract updateOpen(id: string, event: SupportEvent, status: SupportCaseStatus): Promise<SupportCase | null>;
  abstract reserveAction(id: string, action: PendingSupportBusinessAction): Promise<SupportCase | null>;
  abstract completeAction(id: string, action: PendingSupportBusinessAction, event: SupportEvent): Promise<SupportCase | null>;
  abstract releaseAction(id: string, action: PendingSupportBusinessAction): Promise<void>;
}
