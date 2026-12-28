import { isValidPhoneNumber } from 'libphonenumber-js/max';
import { DomainError } from '../../../platform/errors/domain-error';
import type { WhatsAppContact } from './channel';
import { isReplyButton } from './cloud-api';
import { isOptOut } from './welcome-menu';

interface WebhookScope {
  wabaId: string;
  phoneNumberId: string;
  messageId: string;
  occurredAt: Date;
}

export type WebhookEvent = WebhookScope & (
  | { kind: 'text'; from: WhatsAppContact; text: string; replyToMessageId: string | null; buttonId?: string }
  | { kind: 'status'; status: 'sent' | 'delivered' | 'read' | 'failed'; requestId?: string; code?: string }
  | { kind: 'ignored' }
);

class InvalidWebhook extends DomainError {
  readonly kind = 'invalid';
  constructor() { super('Invalid WhatsApp webhook payload'); }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidWebhook();
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new InvalidWebhook();
  return value;
}

function identifier(value: unknown): string {
  if (typeof value !== 'string' || !value || /\s/.test(value)) throw new InvalidWebhook();
  return value;
}

function timestamp(value: unknown): Date {
  // Meta timestamps are Unix seconds. Reject milliseconds and coercions such as null or exponents.
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^[1-9]\d{0,9}$/.test(String(value))) {
    throw new InvalidWebhook();
  }
  return new Date(Number(value) * 1000);
}

function sender(message: Record<string, unknown>): WhatsAppContact {
  const { from, from_user_id: bsuid } = message;
  if (typeof from === 'string' && /^\+?[1-9]\d{6,14}$/.test(from)) {
    const phone = from.startsWith('+') ? from : `+${from}`;
    if (isValidPhoneNumber(phone)) return { kind: 'phone', value: phone };
  }
  if (typeof bsuid === 'string' && /^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(bsuid)) {
    return { kind: 'bsuid', value: bsuid };
  }
  throw new InvalidWebhook();
}

function incoming(scope: WebhookScope, message: Record<string, unknown>): WebhookEvent {
  const type = identifier(message.type);
  let content: { text: string; buttonId?: string };
  if (type === 'interactive') {
    const interactive = record(message.interactive);
    const button = interactive.button_reply;
    if (interactive.type !== 'button_reply' || !isReplyButton(button)) return { ...scope, kind: 'ignored' };
    content = isOptOut(button.title) ? { text: button.title } : { text: button.title, buttonId: button.id };
  } else if (type === 'button') {
    // A template quick reply can withdraw consent. Never treat its payload as a menu choice.
    const label = record(message.button).text;
    if (typeof label !== 'string' || !isOptOut(label)) return { ...scope, kind: 'ignored' };
    content = { text: label };
  } else if (type === 'text') {
    const { body } = record(message.text);
    if (typeof body !== 'string' || !body.trim()) throw new InvalidWebhook();
    content = { text: body };
  } else {
    return { ...scope, kind: 'ignored' };
  }
  const replyId = message.context === undefined ? undefined : record(message.context).id;
  return {
    ...scope, kind: 'text', from: sender(message), ...content,
    replyToMessageId: replyId === undefined ? null : identifier(replyId),
  };
}

function delivery(scope: WebhookScope, item: Record<string, unknown>): WebhookEvent {
  const status = identifier(item.status);
  if (status !== 'sent' && status !== 'delivered' && status !== 'read' && status !== 'failed') {
    return { ...scope, kind: 'ignored' };
  }
  const event: WebhookEvent = { ...scope, kind: 'status', status };
  const callback = item.biz_opaque_callback_data;
  if (typeof callback === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(callback)) event.requestId = callback;
  if (status === 'failed' && Array.isArray(item.errors)) {
    const code: unknown = item.errors[0]?.code;
    if ((typeof code === 'number' || typeof code === 'string') && /^\d{1,9}$/.test(String(code))) {
      event.code = String(code);
    }
  }
  return event;
}

/** Parse the entire batch before any event is applied. Never infer the sender from another message's contacts. */
export function parseWebhook(payload: unknown): WebhookEvent[] {
  const root = record(payload);
  if (root.object !== 'whatsapp_business_account') throw new InvalidWebhook();
  const events: WebhookEvent[] = [];
  for (const rawEntry of list(root.entry)) {
    const entry = record(rawEntry);
    const wabaId = identifier(entry.id);
    for (const rawChange of list(entry.changes)) {
      const change = record(rawChange);
      if (identifier(change.field) !== 'messages') continue;
      const value = record(change.value);
      if (value.messaging_product !== undefined && value.messaging_product !== 'whatsapp') throw new InvalidWebhook();
      const phoneNumberId = identifier(record(value.metadata).phone_number_id);
      if (value.messages === undefined && value.statuses === undefined && !Array.isArray(value.errors)) {
        throw new InvalidWebhook();
      }
      for (const field of ['messages', 'statuses'] as const) {
        if (value[field] === undefined) continue;
        for (const rawItem of list(value[field])) {
          const item = record(rawItem);
          const scope = { wabaId, phoneNumberId, messageId: identifier(item.id), occurredAt: timestamp(item.timestamp) };
          events.push(field === 'messages' ? incoming(scope, item) : delivery(scope, item));
        }
      }
    }
  }
  return events;
}
