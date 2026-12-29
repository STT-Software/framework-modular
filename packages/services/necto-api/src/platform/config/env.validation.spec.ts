import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import { validateEnv } from './env.validation';

const base = {
  MONGODB_URI: 'mongodb://localhost/test',
  JWT_SECRET: randomBytes(32).toString('hex'),
  OTP_SECRET: randomBytes(32).toString('hex'),
};

describe('WhatsApp credential key configuration', () => {
  it('requires an explicit local pilot with an HTTPS origin and a UTC deadline for automatic turn notices', () => {
    const settings = {
      ...base, NODE_ENV: 'development', WHATSAPP_TEST_TURNOS_UNTIL: '2030-01-01T12:00:00Z',
      WHATSAPP_TEST_BUSINESS_ID: 'a'.repeat(24), WHATSAPP_TEST_RECIPIENT: '+12025550123',
      PUBLIC_APP_URL: 'http://localhost:6020', WHATSAPP_TEST_TRACKING_ORIGIN: 'https://tracking.example.test',
    };
    assert.doesNotThrow(() => validateEnv(settings));
    assert.throws(() => validateEnv({ ...settings, NODE_ENV: 'production' }), /WHATSAPP_TEST_TURNOS_UNTIL/);
    assert.throws(() => validateEnv({ ...settings, WHATSAPP_TEST_TURNOS_UNTIL: 'tomorrow' }), /WHATSAPP_TEST_TURNOS_UNTIL/);
    for (const origin of ['', 'http://example.test', 'https://user@example.test', 'https://example.test/other', 'https://example.test#x']) {
      assert.throws(() => validateEnv({ ...settings, WHATSAPP_TEST_TRACKING_ORIGIN: origin }), /HTTPS tracking origin/);
    }
  });
  it('allows the API to start without a key or with an independent 32-byte key', () => {
    assert.doesNotThrow(() => validateEnv(base));
    for (const key of ['', randomBytes(32).toString('hex')]) {
      assert.doesNotThrow(() => validateEnv({ ...base, NECTO_WHATSAPP_ENCRYPTION_KEY: key }));
    }
  });

  it('rejects malformed and reused keys without echoing their values', () => {
    for (const key of ['a'.repeat(63), 'f'.repeat(65), 'z'.repeat(64), base.JWT_SECRET, base.OTP_SECRET.toUpperCase()]) {
      assert.throws(
        () => validateEnv({ ...base, NECTO_WHATSAPP_ENCRYPTION_KEY: key }),
        (error: Error) => error.message.includes('NECTO_WHATSAPP_ENCRYPTION_KEY') && !error.message.includes(key),
      );
    }
  });

  it('keeps webhook verification, app signing, token encryption and login secrets independent', () => {
    const encryption = randomBytes(32).toString('hex');
    const signing = randomBytes(16).toString('hex');
    const verify = randomBytes(32).toString('hex');
    const settings = {
      ...base, NECTO_WHATSAPP_ENCRYPTION_KEY: encryption,
      WHATSAPP_APP_SECRET: signing, WHATSAPP_VERIFY_TOKEN: verify,
    };
    assert.doesNotThrow(() => validateEnv(settings));
    for (const secret of [base.JWT_SECRET, base.OTP_SECRET, signing, encryption]) {
      assert.throws(() => validateEnv({ ...settings, WHATSAPP_VERIFY_TOKEN: secret }), /independent secrets/);
    }
    assert.throws(() => validateEnv({ ...settings, WHATSAPP_APP_SECRET: verify }), /independent secrets/);
  });

  it('rejects invalid international numbers even when the syntax looks like E.164', () => {
    assert.throws(() => validateEnv({ ...base, WHATSAPP_TEST_RECIPIENT: '+999123456789' }), /WHATSAPP_TEST_RECIPIENT/);
  });

  it('accepts only an explicit list of valid international pilot numbers', () => {
    const validate = (value: string) => validateEnv({ ...base, WHATSAPP_TEST_ADDITIONAL_RECIPIENTS: value });
    assert.doesNotThrow(() => validate('+12025550123, +12025550124'));
    for (const invalid of ['*', '12025550123', '+999123456789', '+12025550123,', '+12025550123, *']) {
      assert.throws(() => validate(invalid), /Invalid WHATSAPP_TEST_ADDITIONAL_RECIPIENTS/);
    }
  });
});
