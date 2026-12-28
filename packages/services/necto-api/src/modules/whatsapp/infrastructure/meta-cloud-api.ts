import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { validButtonMenu, WhatsAppCloudApi, type CloudCredentials, type CloudMessage, type CloudResult } from '../domain/cloud-api';

const TIMEOUT_MS = 10_000;
// Explicit throttling and temporary service errors from Meta's WhatsApp error code reference.
const TRANSIENT_CODES = new Set([2, 4, 80007, 130429, 131016, 131056]);

function payload({ recipient, content }: CloudMessage, requestId: string) {
  const common = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    ...(recipient.kind === 'phone' ? { to: recipient.value } : { recipient: recipient.value }),
    biz_opaque_callback_data: requestId,
  };
  if (content.kind === 'text') {
    return {
      ...common, type: 'text',
      context: { message_id: content.replyToMessageId },
      text: { body: content.text, preview_url: false },
    };
  }
  if (content.kind === 'buttons') {
    const buttons = content.buttons.map(({ id, title }) => ({ type: 'reply', reply: { id, title } }));
    return {
      ...common, type: 'interactive',
      context: { message_id: content.replyToMessageId },
      interactive: { type: 'button', body: { text: content.text }, action: { buttons } },
    };
  }
  const parameters = content.parameters.map(text => ({ type: 'text', text }));
  return {
    ...common, type: 'template',
    template: {
      name: content.name, language: { code: content.language },
      ...(parameters.length ? { components: [{ type: 'body', parameters }] } : {}),
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function result(status: number, data: unknown): CloudResult {
  const { messages, error } = isRecord(data) ? data : {};
  if (status >= 200 && status < 300 && error === undefined && Array.isArray(messages) && messages.length === 1) {
    const id: unknown = messages[0]?.id;
    if (typeof id === 'string' && /^wamid\.[a-zA-Z0-9_+.=/-]{1,500}$/.test(id)) {
      return { status: 'accepted', messageId: id };
    }
  }
  if (status >= 400 && status < 500 && status !== 408 && messages === undefined && isRecord(error)) {
    const { code } = error;
    if (typeof code === 'number' && Number.isInteger(code) && code >= 0 && code <= 9_999_999) {
      return { status: 'failed', code: `meta-${code}`, retryable: TRANSIENT_CODES.has(code) };
    }
  }
  return { status: 'uncertain', code: 'meta-unconfirmed' };
}

@Injectable()
export class MetaCloudApi extends WhatsAppCloudApi {
  private readonly version: string | undefined;

  constructor(config: ConfigService) {
    super();
    this.version = config.get<string>('WHATSAPP_GRAPH_VERSION');
  }

  async send({ phoneNumberId, accessToken }: CloudCredentials, message: CloudMessage, requestId: string): Promise<CloudResult> {
    if (!this.version || !/^v[1-9]\d*\.\d+$/.test(this.version) || !/^\d+$/.test(phoneNumberId)
      || !accessToken || /\s/.test(accessToken)) {
      return { status: 'failed', code: 'meta-not-configured', retryable: false };
    }
    if (message.content.kind === 'buttons' && !validButtonMenu(message.content)) {
      return { status: 'failed', code: 'meta-invalid-buttons', retryable: false };
    }
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    try {
      const response = await fetch(`https://graph.facebook.com/${this.version}/${phoneNumberId}/messages`, {
        method: 'POST', redirect: 'error', signal,
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload(message, requestId)),
      });
      return result(response.status, await response.json());
    } catch {
      // Neither a lost response nor an unreadable one proves that the send failed.
      return { status: 'uncertain', code: signal.aborted ? 'meta-timeout' : 'meta-unconfirmed' };
    }
  }
}
