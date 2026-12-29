import type { CloudCredentials, CloudMessage, CloudResult } from './cloud-api';
import type { WhatsAppContact, WhatsAppSendResult } from './channel';
import type { AssignedRoute } from './events';
import type { WebhookEvent } from './webhook';
import type { MenuState } from './welcome-menu';
import type { WhatsAppNotice } from './notice-sources';

export type Line = Omit<CloudCredentials, 'accessToken'>;
export type InboundText = Extract<WebhookEvent, { kind: 'text' }>;
export type Receipt = Extract<WebhookEvent, { kind: 'status' }>;

export abstract class WhatsAppConnections {
  abstract find(businessId: string): Promise<Line | null>;
  abstract findByLine(wabaId: string, phoneNumberId: string): Promise<Line | null>;
  abstract findCredentials(businessId: string): Promise<CloudCredentials | null>;
}

export function sameLine(a: Line | null, b: Line): boolean {
  return a !== null && a.businessId === b.businessId && a.wabaId === b.wabaId && a.phoneNumberId === b.phoneNumberId;
}

export interface IncomingJob extends Line {
  _id: string;
  event: WebhookEvent;
  attempts: number;
}
export type PendingText = IncomingJob & {
  event: InboundText; route?: AssignedRoute; menuState?: MenuState; advisorGroup?: string; messageCount?: number;
  serviceTurnId?: string;
};
export type EventOutcome = 'pending' | 'done' | 'ignored' | 'retry' | AssignedRoute;
export type DeliveryStatus = 'queued' | 'sending' | 'uncertain' | 'accepted' | Receipt['status'];
export interface Dispatch extends Line {
  module: 'turnos' | 'pedidos' | 'test' | 'menu';
  notice?: { request: WhatsAppNotice; permissionVersion: string } & (
    | { templateId: string; serviceSourceId?: never }
    | { serviceSourceId: string; templateId?: never }
  );
  menuVersion?: string;
  menuModules?: string;
  route?: AssignedRoute;
  message: CloudMessage;
  key: string;
}
export interface OutgoingJob extends Dispatch {
  _id: string;
  attempts: number;
  status: DeliveryStatus;
  statusAt: Date;
  messageId?: string;
  code?: string;
}

export abstract class WhatsAppQueue {
  abstract saveEvent(line: Line | null, event: WebhookEvent, now: Date): Promise<void>;
  abstract takeEvent(now: Date): Promise<IncomingJob | null>;
  abstract finishEvent(job: IncomingJob, outcome: EventOutcome, now: Date): Promise<boolean>;
  abstract quotedRoute(line: Line, event: InboundText): Promise<AssignedRoute | null>;
  abstract listPending(line: Line, limit: number): Promise<{ total: number; items: PendingText[] }>;
  abstract assignPending(line: Line, id: string, module: AssignedRoute['module'], actorId: string, now: Date): Promise<PendingText | null>;
  abstract latest(line: Line, phone: string): Promise<PendingText | null>;
  abstract turnRequest(line: Line, phone: string, ticketId: string): Promise<PendingText | null>;
  abstract hasPendingOptOut(businessId: string, contact: WhatsAppContact): Promise<boolean>;
  abstract enqueue(dispatch: Dispatch, now: Date): Promise<WhatsAppSendResult>;
  abstract findOutgoing(line: Line, key: string): Promise<OutgoingJob | null>;
  abstract takeOutgoing(now: Date): Promise<OutgoingJob | null>;
  /** Last check after preparation. A signed callback may already be waiting behind other inbox events. */
  abstract beginDispatch(job: OutgoingJob, now: Date): Promise<'send' | 'skip' | Receipt>;
  abstract finishOutgoing(job: OutgoingJob, result: CloudResult, now: Date): Promise<OutgoingJob | null>;
  abstract receipt(line: Line, event: Receipt): Promise<OutgoingJob | 'unmatched' | null>;
}
