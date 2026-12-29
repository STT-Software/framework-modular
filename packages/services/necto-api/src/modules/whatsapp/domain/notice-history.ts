import type { WhatsAppTurnNotice } from './channel';
import type { DeliveryStatus } from './queue';

export interface WhatsAppTurnDelivery {
  requestId: string;
  event: WhatsAppTurnNotice['event'];
  mode: 'service' | 'template';
  reason?: 'service-window-closed' | 'template-required';
  status: DeliveryStatus;
  at: Date;
}

/** Current status per request, newest request first. Callers authorize access to the turn. */
export abstract class WhatsAppNoticeHistory {
  abstract forTurn(businessId: string, ticketId: string): Promise<WhatsAppTurnDelivery[]>;
}
