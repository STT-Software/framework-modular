import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { WhatsAppChannel, WhatsAppOrderNotice, WhatsAppReply, WhatsAppRequest, WhatsAppTurnNotice } from '../public';
import { WhatsAppChannelService } from './whatsapp-channel.service';
import { moduleRoute, requestRoute, storedRoute } from '../domain/routing';

const occurrence = {
  businessId: 'cafe', occurredAt: new Date('2026-12-28T20:00:00Z'), deduplicationKey: 'created',
};
const turn: WhatsAppTurnNotice = {
  ...occurrence, module: 'turnos', event: 'turn-created', ticketId: 't1', code: 'A-001',
  recipient: { kind: 'phone', value: '+12025550123' },
};
const order: WhatsAppOrderNotice = {
  ...occurrence, module: 'pedidos', event: 'order-ready', orderId: 'o1', code: '1048',
  recipient: { kind: 'bsuid', value: 'CO.example' },
};
const reply: WhatsAppReply = {
  ...occurrence, module: 'pedidos', event: 'reply', conversationId: 'c1', phoneNumberId: '100',
  recipient: order.recipient, replyToMessageId: 'wamid.incoming', text: 'Ready for pickup',
};

function setup() {
  const writes = new Map<string, WhatsAppRequest>();
  const channel: WhatsAppChannel = new WhatsAppChannelService(
    { async isEnabled(id, module) { return id !== 'paused' && (id !== 'only-turns' || module === 'turnos'); } },
    {
      async enqueue(key, request) {
        if (writes.has(key)) return { status: 'duplicate', requestId: 'original' };
        writes.set(key, request);
        return { status: 'queued', requestId: 'original' };
      },
    },
  );
  return { channel, writes };
}

describe('shared WhatsApp request contract', () => {
  it('keeps only the original routing references alongside outgoing messages', () => {
    assert.deepEqual(requestRoute(turn), { module: 'turnos', ticketId: turn.ticketId });
    assert.deepEqual(requestRoute(order), { module: 'pedidos', orderId: order.orderId });
    assert.deepEqual(requestRoute(reply, requestRoute(order)), {
      module: 'pedidos', orderId: order.orderId, conversationId: reply.conversationId,
    });
    assert.deepEqual(requestRoute(reply, moduleRoute('pedidos')), { module: 'pedidos', conversationId: reply.conversationId });
  });

  it('distinguishes manual assignments from incomplete or contradictory outbound context', () => {
    for (const module of ['turnos', 'pedidos'] as const) {
      const manual = moduleRoute(module);
      assert.deepEqual(storedRoute(manual), manual);
      assert.equal(storedRoute(manual, module), null);
    }
    assert.equal(storedRoute(requestRoute(turn), 'pedidos'), null);
    assert.equal(storedRoute({ module: 'pedidos', orderId: ' ', conversationId: 'thread' }), null);
    assert.equal(storedRoute({ module: 'turnos', ticketId: '' }), null);
    assert.equal(storedRoute(undefined), null);
  });

  it('fails closed without a durable outbox instead of acknowledging a fictitious send', async () => {
    const channel = new WhatsAppChannelService({ async isEnabled() { return true; } });
    assert.deepEqual(await channel.send(turn), { status: 'rejected', reason: 'channel-unavailable' });
  });

  it('isolates retries by business, source, event and occurrence, without using the phone or text as a key', async () => {
    const { channel, writes } = setup();
    assert.equal((await channel.send(turn)).status, 'queued');
    assert.deepEqual(await channel.send({ ...turn, occurredAt: new Date() }), { status: 'duplicate', requestId: 'original' });
    const call = { ...turn, event: 'turn-called', deduplicationKey: 'called/2' } as const;
    const other: WhatsAppRequest[] = [
      { ...turn, businessId: 'only-turns' }, { ...turn, ticketId: 't2' }, { ...turn, event: 'turn-called' },
      call, { ...call, deduplicationKey: 'called/4' }, order, { ...order, event: 'order-confirmed' }, reply,
    ];
    for (const request of other) assert.equal((await channel.send(request)).status, 'queued');
    assert.equal(writes.size, 1 + other.length);
    for (const key of writes.keys()) assert.doesNotMatch(key, /12025550123|CO\.example|pickup/);
  });

  it('keeps the authorized business and contact stable across asynchronous checks', async () => {
    const { channel, writes } = setup();
    const input = structuredClone(turn);
    const result = channel.send(input);
    input.businessId = 'paused';
    input.recipient.value = 'other';
    assert.equal((await result).status, 'queued');
    assert.deepEqual([...writes.values()], [turn]);
  });

  it('blocks paused businesses and unavailable modules before enqueueing', async () => {
    const { channel, writes } = setup();
    for (const request of [{ ...turn, businessId: 'paused' }, { ...reply, businessId: 'only-turns' }]) {
      assert.deepEqual(await channel.send(request), { status: 'rejected', reason: 'module-disabled' });
    }
    assert.equal(writes.size, 0);
  });

  it('rejects malformed requests, untrusted extra fields and unsupported event/module combinations', async () => {
    const { channel, writes } = setup();
    for (const change of [
      { businessId: ' ' }, { ticketId: '' }, { deduplicationKey: '' }, { occurredAt: new Date(NaN) },
      { event: 'turn-recalled' }, { module: 'pedidos' }, { accessToken: 'forbidden' },
      { internalNote: 'private' }, { consent: true }, { trackingUrl: 'private' },
    ]) {
      const request = { ...turn, ...change } as WhatsAppRequest;
      assert.deepEqual(await channel.send(request), { status: 'rejected', reason: 'invalid-request' });
    }
    for (const field of ['replyToMessageId', 'conversationId', 'phoneNumberId', 'text']) {
      assert.deepEqual(await channel.send({ ...reply, [field]: ' ' }), { status: 'rejected', reason: 'invalid-request' });
    }
    for (const value of ['3001234567', '+123', '+1 202 555 0123', '+00000000000']) {
      assert.deepEqual(await channel.send({ ...turn, recipient: { kind: 'phone', value } }),
        { status: 'rejected', reason: 'invalid-recipient' });
    }
    assert.deepEqual(await channel.send({ ...turn, recipient: order.recipient } as WhatsAppRequest),
      { status: 'rejected', reason: 'invalid-recipient' });
    assert.equal(writes.size, 0);
  });
});
