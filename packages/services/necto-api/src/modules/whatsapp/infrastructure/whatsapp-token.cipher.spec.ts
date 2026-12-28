import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { WhatsAppTokenCipher } from './whatsapp-token.cipher';

const scope = { businessId: 'business-a', wabaId: '101', phoneNumberId: '201' };
const token = randomBytes(32).toString('hex');
const key = randomBytes(32).toString('hex');

function createCipher(value: string) {
  return new WhatsAppTokenCipher(new ConfigService({ NECTO_WHATSAPP_ENCRYPTION_KEY: value }));
}

describe('WhatsAppTokenCipher', () => {
  const cipher = createCipher(key);

  it('uses a fresh nonce and allows another instance with the same key to recover the token', () => {
    const first = cipher.encrypt(scope, token);
    assert.notEqual(first, cipher.encrypt(scope, token));
    assert.ok(!first.includes(token));
    assert.ok(!JSON.stringify(cipher).includes(key));
    assert.equal(createCipher(key).decrypt(scope, first), token);
  });

  it('authenticates the business, account and phone number independently', () => {
    const encrypted = cipher.encrypt(scope, token);
    for (const change of [{ businessId: 'business-b' }, { wabaId: '102' }, { phoneNumberId: '202' }]) {
      assert.throws(() => cipher.decrypt({ ...scope, ...change }, encrypted), /Unable to decrypt/);
    }
    assert.throws(() => createCipher(randomBytes(32).toString('hex')).decrypt(scope, encrypted), /Unable to decrypt/);
  });

  it('rejects changes to the version, nonce, tag, ciphertext and encoding without disclosing values', () => {
    const encrypted = cipher.encrypt(scope, token);
    const original = Buffer.from(encrypted.slice(3), 'base64url');
    const invalid = ['', encrypted.replace('v1.', 'v2.'), encrypted + '=', encrypted.slice(0, -1)];
    for (const offset of [0, 12, original.length - 1]) {
      const bytes = Buffer.from(original);
      bytes[offset] ^= 1;
      invalid.push('v1.' + bytes.toString('base64url'));
    }
    for (const value of invalid) {
      assert.throws(() => cipher.decrypt(scope, value), { message: 'Unable to decrypt WhatsApp credential' });
    }
  });

  it('refuses missing keys, empty credentials and incomplete scopes', () => {
    const disabled = createCipher('');
    assert.throws(() => disabled.encrypt(scope, token), /not configured/);
    assert.throws(() => disabled.decrypt(scope, cipher.encrypt(scope, token)), /not configured/);
    assert.throws(() => cipher.encrypt(scope, '   '), /Missing WhatsApp access token/);
    for (const field of Object.keys(scope)) {
      assert.throws(() => cipher.encrypt({ ...scope, [field]: '' }, token), /Invalid WhatsApp credential scope/);
    }
  });
});
