import { isValidPhoneNumber } from 'libphonenumber-js/max';
import type { WhatsAppRejection, WhatsAppRequest, WhatsAppSendResult } from './channel';

/** Private persistence boundary. No request may be reported as queued before a durable write. */
export abstract class WhatsAppOutbox {
  abstract enqueue(key: string, request: WhatsAppRequest): Promise<WhatsAppSendResult>;
}

const common = ['businessId', 'module', 'event', 'deduplicationKey', 'occurredAt', 'recipient'];
const present = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

/** Keep credentials, internal notes and caller-supplied delivery or consent flags out of the outbox. */
export function invalidRequest(request: WhatsAppRequest): WhatsAppRejection | null {
  if (!request || !present(request.businessId) || !present(request.deduplicationKey)
    || !(request.occurredAt instanceof Date) || !Number.isFinite(request.occurredAt.getTime())) return 'invalid-request';

  const { recipient } = request;
  if (!recipient || !present(recipient.value) || Object.keys(recipient).some(k => k !== 'kind' && k !== 'value')) {
    return 'invalid-recipient';
  }
  if (recipient.kind === 'phone') {
    if (!/^\+[1-9]\d{6,14}$/.test(recipient.value) || !isValidPhoneNumber(recipient.value)) return 'invalid-recipient';
  } else if (recipient.kind !== 'bsuid' || request.module !== 'pedidos' || /\s/.test(recipient.value)) {
    return 'invalid-recipient';
  }

  let fields: string[];
  switch (request.event) {
    case 'turn-created':
    case 'turn-called':
      if (request.module !== 'turnos' || !present(request.ticketId) || !present(request.code)) return 'invalid-request';
      fields = ['ticketId', 'code'];
      break;
    case 'order-confirmed':
    case 'order-ready':
      if (request.module !== 'pedidos' || !present(request.orderId) || !present(request.code)) return 'invalid-request';
      fields = ['orderId', 'code'];
      break;
    case 'reply':
      if (request.module !== 'pedidos' || !present(request.conversationId) || !present(request.phoneNumberId)
        || !present(request.replyToMessageId) || !present(request.text)) return 'invalid-request';
      fields = ['conversationId', 'phoneNumberId', 'replyToMessageId', 'text'];
      break;
    default:
      return 'invalid-request';
  }
  return Object.keys(request).every(key => common.includes(key) || fields.includes(key)) ? null : 'invalid-request';
}

export function requestKey(request: WhatsAppRequest): string {
  const sourceId = request.module === 'turnos' ? request.ticketId
    : request.event === 'reply' ? request.conversationId : request.orderId;
  return JSON.stringify([request.businessId, request.module, request.event, sourceId, request.deduplicationKey]);
}
