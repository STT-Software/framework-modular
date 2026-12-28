import type { WhatsAppContact } from './channel';

interface MessageScope {
  businessId: string;
  phoneNumberId: string;
  occurredAt: Date;
}

/** A pending message is reserved for an authorized administrator. */
export type WhatsAppRoute =
  | { module: 'turnos'; ticketId: string }
  | { module: 'pedidos'; orderId?: string }
  | { module: 'pending' };

export class WhatsAppMessageReceived {
  constructor(readonly message: MessageScope & {
    messageId: string;
    from: WhatsAppContact;
    text: string;
    replyToMessageId: string | null;
    route: WhatsAppRoute;
  }) {}
}

type Delivery =
  | { status: 'accepted' | 'sent' | 'delivered' | 'read'; messageId: string }
  | { status: 'failed'; messageId: string | null; code: string; retryable: boolean };

export class WhatsAppDeliveryChanged {
  constructor(readonly delivery: MessageScope & Delivery & {
    module: 'turnos' | 'pedidos';
    requestId: string;
  }) {}
}
