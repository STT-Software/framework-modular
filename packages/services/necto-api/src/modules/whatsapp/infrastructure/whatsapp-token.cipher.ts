import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { whatsAppEncryptionKey } from '../../../platform/config/env.validation';

export interface WhatsAppTokenScope {
  businessId: string;
  wabaId: string;
  phoneNumberId: string;
}

const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const PREFIX = 'v1.';

function associatedData({ businessId, wabaId, phoneNumberId }: WhatsAppTokenScope): Buffer {
  const ids = [businessId, wabaId, phoneNumberId];
  if (ids.some(id => typeof id !== 'string' || !id || id.trim() !== id)) {
    throw new Error('Invalid WhatsApp credential scope');
  }
  return Buffer.from(JSON.stringify(['whatsapp-access-token-v1', ...ids]));
}

@Injectable()
export class WhatsAppTokenCipher {
  readonly #key: Buffer | undefined;

  constructor(config: ConfigService) {
    this.#key = whatsAppEncryptionKey(config.get('NECTO_WHATSAPP_ENCRYPTION_KEY'));
  }

  private requireKey(): Buffer {
    if (!this.#key) throw new Error('WhatsApp credential storage is not configured');
    return this.#key;
  }

  encrypt(scope: WhatsAppTokenScope, accessToken: string): string {
    if (typeof accessToken !== 'string' || !accessToken.trim()) throw new Error('Missing WhatsApp access token');
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.requireKey(), nonce, { authTagLength: TAG_BYTES });
    cipher.setAAD(associatedData(scope));
    const ciphertext = Buffer.concat([cipher.update(accessToken, 'utf8'), cipher.final()]);
    return PREFIX + Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64url');
  }

  decrypt(scope: WhatsAppTokenScope, encrypted: string): string {
    const key = this.requireKey();
    try {
      const envelope = Buffer.from(encrypted.slice(PREFIX.length), 'base64url');
      if (envelope.length <= NONCE_BYTES + TAG_BYTES || PREFIX + envelope.toString('base64url') !== encrypted) {
        throw new Error('Malformed WhatsApp credential');
      }
      const nonce = envelope.subarray(0, NONCE_BYTES);
      const decipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES });
      decipher.setAAD(associatedData(scope));
      decipher.setAuthTag(envelope.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
      return Buffer.concat([decipher.update(envelope.subarray(NONCE_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
    } catch {
      throw new Error('Unable to decrypt WhatsApp credential');
    }
  }
}
