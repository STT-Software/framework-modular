import type { WhatsAppContact } from './channel';

export interface CloudCredentials {
  businessId: string;
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
}

interface ReplyButton {
  id: string;
  title: string;
}

export interface CloudMessage {
  recipient: WhatsAppContact;
  content:
    | { kind: 'text'; text: string; replyToMessageId: string }
    | { kind: 'buttons'; text: string; buttons: ReplyButton[]; replyToMessageId: string }
    | { kind: 'template'; name: string; language: string; parameters: string[] };
}

function fits(value: unknown, limit: number, multiline = false): value is string {
  if (typeof value !== 'string' || value.length > limit * 2 || !value.trim() || [...value].length > limit) return false;
  return !/[\p{Cc}\p{Cs}]/u.test(multiline ? value.replace(/[\r\n\t]/g, '') : value);
}

/** Validate both directions without changing the opaque ID returned by Meta. */
export function isReplyButton(value: unknown): value is ReplyButton {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('id' in value) || !('title' in value)) return false;
  const { id, title } = value;
  return fits(id, 256) && id === id.trim() && fits(title, 20) && title === title.trim();
}

export function validButtonMenu(menu: Extract<CloudMessage['content'], { kind: 'buttons' }>): boolean {
  const { text, buttons, replyToMessageId } = menu;
  if (!fits(text, 1024, true) || typeof replyToMessageId !== 'string' || !replyToMessageId || /[\s\p{Cc}\p{Cs}]/u.test(replyToMessageId)
    || !Array.isArray(buttons) || buttons.length < 1 || buttons.length > 3) return false;
  const ids = new Set<string>();
  const titles = new Set<string>();
  for (const button of buttons) {
    if (!isReplyButton(button)) return false;
    ids.add(button.id);
    titles.add(button.title.normalize());
  }
  return ids.size === buttons.length && titles.size === buttons.length;
}

/** An uncertain outcome may already have reached the recipient. Never retry it automatically. */
export type CloudResult =
  | { status: 'accepted'; messageId: string }
  | { status: 'failed'; code: string; retryable: boolean }
  | { status: 'uncertain'; code: string };

export abstract class WhatsAppCloudApi {
  abstract send(credentials: CloudCredentials, message: CloudMessage, requestId: string): Promise<CloudResult>;
}
