import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import type { MailMessage } from '../../../platform/mail/mail-transport';
import { FixedClock } from '../../../platform/time/fixed-clock.spec';
import type { SupportCase, SupportCaseRepository } from '../domain/support-case';
import { SupportAccountEmailService } from './support-account-email.service';

const staff = { id: 'staff', username: 'support', email: 'support@necto.test' };
const previous = 'old@necto.test';
const destination = 'new@necto.test';
const request = () => ({ newEmail: ' NEW@Necto.test ', operationId: randomUUID(), reason: 'Confirmed by owner' });

function setup() {
  const clock = new FixedClock();
  const messages: MailMessage[] = [];
  const record: SupportCase = {
    id: 'case', clientId: 'owner', type: 'access', status: 'open', subject: 'Access',
    createdAt: clock.now(), updatedAt: clock.now(), history: [],
  };
  const unexpected = async () => { throw new Error('Unexpected call'); };
  const cases: SupportCaseRepository = {
    transaction: work => work(),
    findById: async () => record,
    saveEmailChange: async (_, pending, at, event) => {
      record.pendingEmail = pending;
      record.updatedAt = at;
      if (event) record.history.push(event);
      return record;
    },
    list: unexpected, create: unexpected, updateOpen: unexpected, reserveAction: unexpected,
    completeAction: unexpected, releaseAction: unexpected,
  };
  const accounts = {
    checkDestination: async (id: string, email: string) => {
      assert.equal(id, record.clientId);
      assert.equal(email, destination);
      return previous;
    },
    update: unexpected,
  };
  const service = new SupportAccountEmailService(
    cases, accounts, { listOwned: unexpected, inspect: unexpected, apply: unexpected },
    { send: async message => { messages.push(message); return { messageId: null }; } },
    clock, new ConfigService({ OTP_SECRET: 'test'.repeat(12) }),
  );
  const send = (input = request()) => service.request(staff, record.id, input);
  const confirm = (code: string, operationId = record.pendingEmail!.operationId) =>
    service.confirm(staff, record.id, { operationId, code });
  const latestCode = () => messages.at(-1)!.text.match(/\b\d{6}\b/)![0];
  return { record, messages, send, confirm, latestCode, clock, accounts };
}

it('requires an open case and propagates same-address and destination conflicts before delivery', async () => {
  const { record, messages, send, accounts } = setup();
  record.status = 'resolved';
  await assert.rejects(send(), { code: 'support-case-resolved' });
  record.status = 'open';
  for (const code of ['account-email-same', 'account-email-taken']) {
    accounts.checkDestination = async () => { throw Object.assign(new Error(), { code }); };
    await assert.rejects(send(), { code });
  }
  assert.equal(messages.length, 0);
  assert.equal(record.pendingEmail, undefined);
});

it('sends once to the normalized address, keeps only a private HMAC and rotates after 60 seconds', async () => {
  const { record, messages, send, confirm, latestCode, clock } = setup();
  const first = request();
  const view = await send(first);
  await send(first);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, destination);
  assert.doesNotMatch(messages[0].subject, /[\r\n]/);
  const code = latestCode();
  assert.ok(messages[0].html.includes(code));
  assert.match(record.pendingEmail!.codeHmac, /^[a-f0-9]{64}$/);
  assert.ok(!('code' in record.pendingEmail!));
  assert.ok(!('codeHmac' in view.pendingEmail!));
  assert.equal(view.pendingEmail?.previousEmail, previous);
  assert.equal(view.pendingEmail?.attemptsLeft, 5);
  clock.advance(59_999);
  await assert.rejects(send(), { code: 'email-resend-too-soon', retryAfterSeconds: 1 });
  clock.advance(1);
  await send();
  assert.notEqual(latestCode(), code);
  await assert.rejects(confirm(code, first.operationId), { code: 'email-request-replaced' });
  await assert.rejects(confirm(code), { code: 'email-code-invalid' });
});

it('rejects the correct code at the exact 15-minute expiry', async () => {
  const { send, confirm, latestCode, clock } = setup();
  await send();
  clock.advance(900_000);
  await assert.rejects(confirm(latestCode()), { code: 'email-code-expired' });
});

it('locks on the fifth failure, including a later correct code, until a new request', async () => {
  const { send, confirm, latestCode, record, clock } = setup();
  await send();
  const wrong = latestCode() === '000000' ? '000001' : '000000';
  for (let i = 1; i <= 5; i++) {
    await assert.rejects(confirm(wrong), { code: i === 5 ? 'email-code-locked' : 'email-code-invalid' });
    assert.equal(record.pendingEmail?.attempts, i);
  }
  await assert.rejects(confirm(latestCode()), { code: 'email-code-locked' });
  clock.advance(60_000);
  assert.equal((await send()).pendingEmail?.attemptsLeft, 5);
});
