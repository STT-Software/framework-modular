import type { PendingSupportBusinessAction, SupportBusinessActionAudit } from './support-business-action';

export const SUPPORT_CASE_TYPES = ['general', 'access'] as const;
export type SupportCaseType = (typeof SUPPORT_CASE_TYPES)[number];

export const SUPPORT_CASE_STATUSES = ['open', 'resolved'] as const;
export type SupportCaseStatus = (typeof SUPPORT_CASE_STATUSES)[number];

export const SUPPORT_EVENT_KINDS = ['opened', 'note', 'resolved', 'business-action'] as const;
export type SupportEventKind = (typeof SUPPORT_EVENT_KINDS)[number];

export interface SupportEvent {
  kind: SupportEventKind;
  at: Date;
  actorId: string;
  actorUsername: string;
  text: string;
  action?: SupportBusinessActionAudit;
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
  pendingAction?: PendingSupportBusinessAction | null;
}

export interface OpenSupportCase {
  clientId: string;
  type: SupportCaseType;
  subject: string;
  note: string;
}

export abstract class SupportCaseRepository {
  abstract list(): Promise<SupportCase[]>;
  abstract findById(id: string): Promise<SupportCase | null>;
  abstract create(input: Omit<SupportCase, 'id'>): Promise<SupportCase>;
  abstract updateOpen(id: string, event: SupportEvent, status: SupportCaseStatus): Promise<SupportCase | null>;
  abstract reserveAction(id: string, action: PendingSupportBusinessAction): Promise<SupportCase | null>;
  abstract completeAction(id: string, action: PendingSupportBusinessAction, event: SupportEvent): Promise<SupportCase | null>;
  abstract releaseAction(id: string, action: PendingSupportBusinessAction): Promise<void>;
}
