import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError } from '../../../platform/errors/domain-error';
import { parseWebhook } from './webhook';

const timestamp = '1770000000';
const scope = { wabaId: '100', phoneNumberId: '101', occurredAt: new Date(1770000000000) };
const text = { type: 'text', id: 'wamid.first', timestamp, from: '12025550123', text: { body: '  Hello!\n' } };
const receipt = { id: 'wamid.outbound', timestamp, status: 'sent' };

function change(data: object, phoneNumberId = scope.phoneNumberId) {
  return {
    field: 'messages',
    value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phoneNumberId }, ...data },
  };
}

function webhook(...changes: unknown[]) {
  return { object: 'whatsapp_business_account', entry: [{ id: scope.wabaId, changes }] };
}

function assertInvalid(payload: unknown) {
  assert.throws(() => parseWebhook(payload), error => error instanceof DomainError && error.kind === 'invalid');
}

describe('WhatsApp webhook normalization', () => {
  it('recognizes explicit opt-out buttons but never trusts a template payload as a destination', () => {
    const events = parseWebhook(webhook(change({ messages: [
      { ...text, type: 'button', button: { text: 'BAJA', payload: 'external' } },
      { ...text, type: 'button', button: { text: 'Pedidos', payload: 'menu' } },
      { ...text, type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'external', title: 'STOP' } } },
    ] })));
    assert.deepEqual(events.map(event => event.kind === 'text' ? [event.text, event.buttonId] : event.kind),
      [['BAJA', undefined], 'ignored', ['STOP', undefined]]);
  });

  it('keeps a tapped button ID separate from its title and links it to the original menu', () => {
    const selection = {
      type: 'interactive', id: 'wamid.selection', timestamp, from: text.from, context: { id: 'wamid.menu', from: '101' },
      interactive: { type: 'button_reply', button_reply: { id: 'menu:123:orders', title: 'Pedidos', extra: 'private' } },
    };
    const result = parseWebhook(webhook(change({ messages: [
      selection,
      { ...selection, id: 'wamid.bsuid', from: undefined, from_user_id: 'CO.Example', context: undefined },
      { ...text, text: { body: 'Pedidos' }, buttonId: 'menu:123:orders', interactive: selection.interactive },
    ] })));
    assert.deepEqual(result, [
      { ...scope, kind: 'text', messageId: selection.id, from: { kind: 'phone', value: '+12025550123' },
        text: 'Pedidos', buttonId: 'menu:123:orders', replyToMessageId: 'wamid.menu' },
      { ...scope, kind: 'text', messageId: 'wamid.bsuid', from: { kind: 'bsuid', value: 'CO.Example' },
        text: 'Pedidos', buttonId: 'menu:123:orders', replyToMessageId: null },
      { ...scope, kind: 'text', messageId: text.id, from: { kind: 'phone', value: '+12025550123' },
        text: 'Pedidos', replyToMessageId: null },
    ]);
  });

  it('ignores unsupported actions and malformed buttons without falling back to the label or an attached text field', () => {
    const valid = { id: 'menu:1', title: 'Turnos' };
    const actions = [
      { type: 'list_reply', list_reply: valid }, { type: 'product', button_reply: valid }, { type: 'button_reply' },
      ...[null, [], { title: 'Turnos' }, { id: 'only-id' }, { ...valid, id: ' ' }, { ...valid, id: 1 },
        { ...valid, id: 'a'.repeat(257) }, { ...valid, title: 'a'.repeat(21) }, { ...valid, title: 'A\nB' },
      ].map(button_reply => ({ type: 'button_reply', button_reply })),
    ];
    const messages = actions.map((interactive, i) => ({ ...text, id: 'wamid.invalid-' + i, type: 'interactive', interactive }));
    assert.deepEqual(parseWebhook(webhook(change({ messages }))),
      messages.map(({ id }) => ({ ...scope, kind: 'ignored', messageId: id })));
    const selection = { ...text, type: 'interactive', interactive: { type: 'button_reply', button_reply: valid } };
    assertInvalid(webhook(change({ messages: [{ ...selection, from: null }] })));
    assertInvalid(webhook(change({ messages: [{ ...selection, context: { id: [] } }] })));
  });

  it('keeps the account, line, contact and reply associated with each message across a batch', () => {
    const payload = webhook(
      change({
        contacts: [{ wa_id: '12025550199', profile: { name: 'Unrelated' } }],
        messages: [
          { ...text, context: { id: 'wamid.previous' }, from_user_id: 'US.example' },
          { type: 'text', id: 'wamid.second', timestamp, from_user_id: 'CO.Example2', text: { body: 'Hello' },
            context: { forwarded: true } },
        ],
        statuses: [receipt],
      }),
      change({ statuses: [{ ...receipt, status: 'delivered' }] }, '102'),
    );
    payload.entry.push({ id: '200', changes: [change({ messages: [
      { ...text, id: 'wamid.third', from: '+12025550124', timestamp: 1770000001 },
    ] }, '201')] });
    const original = structuredClone(payload);
    assert.deepEqual(parseWebhook(payload), [
      { ...scope, kind: 'text', messageId: text.id, from: { kind: 'phone', value: '+12025550123' },
        text: text.text.body, replyToMessageId: 'wamid.previous' },
      { ...scope, kind: 'text', messageId: 'wamid.second', from: { kind: 'bsuid', value: 'CO.Example2' },
        text: 'Hello', replyToMessageId: null },
      { ...scope, kind: 'status', messageId: receipt.id, status: 'sent' },
      { ...scope, phoneNumberId: '102', kind: 'status', messageId: receipt.id, status: 'delivered' },
      { wabaId: '200', phoneNumberId: '201', occurredAt: new Date(1770000001000), messageId: 'wamid.third',
        kind: 'text', from: { kind: 'phone', value: '+12025550124' }, text: text.text.body, replyToMessageId: null },
    ]);
    assert.deepEqual(payload, original);
  });

  it('keeps only the request identifier and numeric error code from provider details', () => {
    const requestId = '00000000-0000-4000-8000-000000000000';
    const failed = { ...receipt, status: 'failed', biz_opaque_callback_data: requestId };
    const result = parseWebhook(webhook(change({ statuses: [
      { ...receipt, status: 'read', biz_opaque_callback_data: requestId, recipient_id: '12025550123' },
      { ...failed, errors: [{ code: 131047, title: 'Private', error_data: { details: 'Private' } }] },
      { ...failed, errors: [{ code: '130429' }] },
      { ...failed, biz_opaque_callback_data: '{"private":"data"}', errors: [{ code: 'private data' }] },
      { ...failed, biz_opaque_callback_data: { id: requestId }, errors: [{ code: [131047] }] },
    ] })));
    const base = { ...scope, kind: 'status', messageId: receipt.id };
    assert.deepEqual(result, [
      { ...base, status: 'read', requestId },
      { ...base, status: 'failed', requestId, code: '131047' },
      { ...base, status: 'failed', requestId, code: '130429' },
      { ...base, status: 'failed' },
      { ...base, status: 'failed' },
    ]);
  });

  it('retains identifiers of unsupported items and skips other subscriptions and account errors', () => {
    const payload = webhook(
      { field: 'account_update', value: { messages: [text] } },
      change({ errors: [{ code: 130429, message: 'Account error' }] }),
      change({
        messages: [{ type: 'image', id: 'wamid.photo', timestamp, image: { caption: 'Private' } }],
        statuses: [{ ...receipt, status: 'played' }],
      }),
    );
    assert.deepEqual(parseWebhook(payload), [
      { ...scope, kind: 'ignored', messageId: 'wamid.photo' },
      { ...scope, kind: 'ignored', messageId: receipt.id },
    ]);
  });

  it('rejects invalid envelopes, routing identifiers and malformed lists before returning any events', () => {
    for (const payload of [
      null, [], {}, { ...webhook(), object: 'page' }, { ...webhook(), entry: {} },
      { ...webhook(), entry: [{ changes: [change({ messages: [text] })] }] },
      { ...webhook(), entry: [{ id: '100', changes: null }] },
      webhook(null), webhook({ field: 'messages' }), webhook(change({})),
      webhook(change({ statuses: [receipt], messaging_product: 'other' })),
      webhook(change({ metadata: {}, messages: [text] })), webhook(change({ messages: [] }, ' ')),
      webhook(change({ messages: {} })), webhook(change({ statuses: null })),
      webhook(change({ messages: [text] }), change({ statuses: [{ ...receipt, id: '' }] })),
    ]) assertInvalid(payload);
  });

  it('rejects invalid timestamps, missing senders and malformed text or reply fields', () => {
    for (const badTimestamp of [undefined, null, ' ', '0', -1, '1.5', '1e9', '1770000000000', [timestamp], NaN]) {
      assertInvalid(webhook(change({ statuses: [{ ...receipt, timestamp: badTimestamp }] })));
    }
    for (const override of [
      { id: ' ' }, { timestamp: 'not-a-date' }, { type: null }, { text: { body: 42 } }, { text: {} },
      { from: '1202' }, { from: '1 202 555 0123' }, { from: undefined }, { from: null, from_user_id: 'bad id' },
      { context: { id: [] } },
    ]) {
      assertInvalid(webhook(change({ contacts: [{ wa_id: text.from }], messages: [{ ...text, ...override }] })));
    }
  });
});
