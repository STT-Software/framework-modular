import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EventBus } from '../../platform/events/event-bus';
import {
  WhatsAppDeliveryChanged, WhatsAppMessageReceived, type WhatsAppReply, type WhatsAppSendResult,
} from './public';

const scope = { businessId: 'business-1', phoneNumberId: 'line-1' };
const incoming = new WhatsAppMessageReceived({
  ...scope, occurredAt: new Date('2026-12-01T10:00:00Z'),
  route: { module: 'pedidos', orderId: 'order-1' },
  from: { kind: 'bsuid', value: 'CO.EXAMPLE' }, text: 'Is my order ready?',
  messageId: 'wamid.incoming', replyToMessageId: 'wamid.previous',
});

describe('Pedidos examples using the public WhatsApp contract', () => {
  it('keeps pending messages out of Pedidos and addresses a reply without a phone number', async () => {
    const bus = new EventBus();
    const routed: WhatsAppMessageReceived['message'][] = [];
    bus.subscribe(WhatsAppMessageReceived, ({ message }) => {
      if (message.businessId === scope.businessId && message.route.module === 'pedidos') routed.push(message);
    });
    await bus.publish(new WhatsAppMessageReceived({
      ...incoming.message, messageId: 'wamid.unassigned', route: { module: 'pending' },
    }));
    await bus.publish(incoming);
    assert.deepEqual(routed, [incoming.message]);

    // After an authorized reply action, reuse its local message ID on retries.
    const [message] = routed;
    const reply: WhatsAppReply = {
      module: 'pedidos', event: 'reply', conversationId: 'conversation-1',
      businessId: message.businessId, phoneNumberId: message.phoneNumberId,
      recipient: message.from, replyToMessageId: message.messageId,
      deduplicationKey: 'local-reply-1', occurredAt: new Date('2026-12-01T10:01:00Z'),
      text: 'Your order is ready.',
    };
    assert.deepEqual(reply.recipient, { kind: 'bsuid', value: 'CO.EXAMPLE' });
    assert.equal(reply.replyToMessageId, 'wamid.incoming');
    assert.equal(reply.phoneNumberId, 'line-1');
  });

  it('correlates delivery or a safe failure with the queued request, even before a provider ID exists', async () => {
    const bus = new EventBus();
    // Example results of two separate sends. Neither receipt proves delivery.
    const queued = { status: 'queued', requestId: 'request-1' } satisfies WhatsAppSendResult;
    const other = { status: 'queued', requestId: 'request-2' } satisfies WhatsAppSendResult;
    const outcomes = new Map<string, object>();
    bus.subscribe(WhatsAppDeliveryChanged, ({ delivery }) => {
      if (delivery.module !== 'pedidos' || delivery.businessId !== scope.businessId
        || delivery.phoneNumberId !== scope.phoneNumberId) return;
      if (delivery.requestId !== queued.requestId && delivery.requestId !== other.requestId) return;
      outcomes.set(delivery.requestId, delivery.status === 'failed'
        ? { status: delivery.status, code: delivery.code, retryable: delivery.retryable }
        : { status: delivery.status, messageId: delivery.messageId });
    });
    const base = { ...scope, module: 'pedidos', occurredAt: new Date('2026-12-01T10:02:00Z') } as const;
    const delivered = new WhatsAppDeliveryChanged({
      ...base, requestId: queued.requestId, status: 'delivered', messageId: 'wamid.outgoing',
    });
    await bus.publish(new WhatsAppDeliveryChanged({ ...delivered.delivery, businessId: 'business-2' }));
    assert.equal(outcomes.size, 0);
    await bus.publish(delivered);
    await bus.publish(new WhatsAppDeliveryChanged({
      ...base, requestId: other.requestId, status: 'failed', messageId: null,
      code: 'template-required', retryable: false,
    }));
    assert.deepEqual(outcomes.get(queued.requestId), { status: 'delivered', messageId: 'wamid.outgoing' });
    assert.deepEqual(outcomes.get(other.requestId), { status: 'failed', code: 'template-required', retryable: false });
  });
});
