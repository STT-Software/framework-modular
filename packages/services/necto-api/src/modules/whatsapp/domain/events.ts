import type { WhatsAppContact } from './channel';

interface MessageScope {
  businessId: string;
  phoneNumberId: string;
  occurredAt: Date;
}

/** A manual assignment selects a module without inventing a ticket, order or conversation. */
export type AssignedRoute =
  | { module: 'turnos'; ticketId: string | null }
  | { module: 'pedidos'; orderId?: string; conversationId?: string };

/** Pending text stays in the administrator's inbox until a destination is known. */
export type WhatsAppRoute = AssignedRoute | { module: 'pending' };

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
