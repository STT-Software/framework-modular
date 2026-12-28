import type { WhatsAppContact } from './channel';

export interface CloudCredentials {
  businessId: string;
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
}

export interface CloudMessage {
  recipient: WhatsAppContact;
  content:
    | { kind: 'text'; text: string; replyToMessageId: string }
    | { kind: 'template'; name: string; language: string; parameters: string[] };
}

/** An uncertain outcome may already have reached the recipient. Never retry it automatically. */
export type CloudResult =
  | { status: 'accepted'; messageId: string }
  | { status: 'failed'; code: string; retryable: boolean }
  | { status: 'uncertain'; code: string };

export abstract class WhatsAppCloudApi {
  abstract send(credentials: CloudCredentials, message: CloudMessage, requestId: string): Promise<CloudResult>;
}
