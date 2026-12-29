import type { WhatsAppRejection, WhatsAppTurnNotice } from './channel';
import type { DeliveryStatus } from './queue';

// Only local, user-actionable reasons may leave the WhatsApp module.
export const publicNoticeReasons = [
  'stale-event', 'opted-out', 'consent-required', 'service-window-closed', 'template-required',
  'line-mismatch', 'channel-unavailable', 'module-disabled',
] as const satisfies readonly WhatsAppRejection[];

export interface WhatsAppTurnDelivery {
  requestId: string;
  event: WhatsAppTurnNotice['event'];
  mode: 'service' | 'template';
  reason?: typeof publicNoticeReasons[number];
  attempts?: number;
  nextAttemptAt?: Date;
  status: DeliveryStatus;
  at: Date;
}

/** Current status per request, newest request first. Callers authorize access to the turn. */
export abstract class WhatsAppNoticeHistory {
  abstract forTurn(businessId: string, ticketId: string): Promise<WhatsAppTurnDelivery[]>;
}
