export type WhatsAppPhone = { kind: 'phone'; value: string };
export type WhatsAppContact = WhatsAppPhone | { kind: 'bsuid'; value: string };

interface RequestBase {
  businessId: string;
  /** Stable for retries of the same occurrence, scoped by business, module, event and source. */
  deduplicationKey: string;
  occurredAt: Date;
}

/** The private link for turn-created must be minted at dispatch, never put in the request. */
export type WhatsAppTurnNotice = RequestBase & {
  module: 'turnos';
  event: 'turn-created' | 'turn-called';
  ticketId: string;
  code: string;
  recipient: WhatsAppPhone;
};

export type WhatsAppOrderNotice = RequestBase & {
  module: 'pedidos';
  event: 'order-confirmed' | 'order-ready';
  orderId: string;
  code: string;
  recipient: WhatsAppContact;
};

export type WhatsAppReply = RequestBase & {
  module: 'pedidos';
  event: 'reply';
  conversationId: string;
  /** The original line is a constraint, never a caller-selected sender. */
  phoneNumberId: string;
  replyToMessageId: string;
  recipient: WhatsAppContact;
  text: string;
};

export type WhatsAppRequest = WhatsAppTurnNotice | WhatsAppOrderNotice | WhatsAppReply;
export type WhatsAppRejection =
  | 'invalid-request' | 'invalid-recipient' | 'module-disabled' | 'channel-unavailable'
  | 'line-mismatch' | 'consent-required' | 'opted-out' | 'template-required' | 'service-window-closed' | 'stale-event';

/** Queued only acknowledges local persistence. Provider acceptance and delivery are separate events. */
export type WhatsAppSendResult =
  | { status: 'queued' | 'duplicate'; requestId: string }
  | { status: 'rejected'; reason: WhatsAppRejection };

export abstract class WhatsAppChannel {
  abstract send(request: WhatsAppRequest): Promise<WhatsAppSendResult>;
}
