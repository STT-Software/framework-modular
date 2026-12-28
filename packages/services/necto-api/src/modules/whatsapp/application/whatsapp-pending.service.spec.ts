import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BusinessAccessView } from '../../businesses/public';
import type { WhatsAppRoute } from '../domain/events';
import { type Line, type PendingText, sameLine, type WhatsAppQueue } from '../domain/queue';
import { WhatsAppPendingService } from './whatsapp-pending.service';

const line: Line = { businessId: 'shop', wabaId: '101', phoneNumberId: '201' };
const email = 'admin@example.test';
const now = new Date('2026-12-28T20:00:00Z');
const id = 'a'.repeat(64);
const unavailable = { kind: 'conflict', code: 'whatsapp-pending-unavailable' };

function setup() {
  const business: BusinessAccessView = {
    id: line.businessId, ownerId: 'owner', name: 'Shop', category: 'retail', categoryOther: null,
    status: 'active', modules: ['pedidos', 'inventario', 'turnos'],
    boss: { email, name: 'Admin', assignmentId: 'assignment-1' },
  };
  const phone: PendingText = {
    ...line, _id: id, attempts: 1,
    event: {
      kind: 'text', phoneNumberId: line.phoneNumberId, wabaId: line.wabaId, messageId: 'wamid.private', occurredAt: now,
      from: { kind: 'phone', value: '+12025550123' }, text: 'Where is my order?', replyToMessageId: 'wamid.original',
    },
  };
  const privateContact: PendingText = {
    ...phone, _id: 'b'.repeat(64),
    event: { ...phone.event, from: { kind: 'bsuid', value: 'CO.PRIVATE' }, text: 'Hello', replyToMessageId: null },
  };
  const entries = [phone, privateContact];
  const lines = new Map([[line.businessId, line]]);
  const reads: Parameters<WhatsAppQueue['listPending']>[] = [];
  const writes: Parameters<WhatsAppQueue['assignPending']>[] = [];
  const published: [PendingText, WhatsAppRoute][] = [];
  const service = new WhatsAppPendingService(
    { async find(id) { return id === business.id ? business : null; } },
    { async find(id) { return lines.get(id) ?? null; } },
    {
      async listPending(...args) {
        reads.push(args);
        return { total: 25, items: entries };
      },
      async assignPending(...args) {
        writes.push(args);
        const index = entries.findIndex(entry => sameLine(args[0], entry) && entry._id === args[1]);
        return index < 0 ? null : entries.splice(index, 1)[0];
      },
    },
    { async publish(entry, route) { published.push([entry, route]); } },
    { now: () => now },
    { async resolveAdvisor() { return null; } },
  );
  return { service, business, lines, entries, phone, privateContact, reads, writes, published };
}

describe('WhatsAppPendingService', () => {
  it('lists only the current line, bounds the read and masks phone and business-scoped identities', async () => {
    const { service, reads } = setup();
    assert.deepEqual(await service.list('  ADMIN@EXAMPLE.TEST ', 'shop'), {
      connected: true, modules: ['turnos', 'pedidos'], total: 25,
      items: [
        { id, at: now.toISOString(), text: 'Where is my order?', senderLabel: '•••• 0123', quoted: true },
        { id: 'b'.repeat(64), at: now.toISOString(), text: 'Hello', senderLabel: 'WhatsApp', quoted: false },
      ],
    });
    assert.deepEqual(reads, [[line, 20]]);
  });

  it('never looks up pending messages for a missing business, a non-administrator or a paused business', async () => {
    const { service, business, reads, writes } = setup();
    for (const [actor, businessId] of [[email, 'missing'], ['operator@example.test', 'shop'], [email, 'shop']]) {
      if (actor === email && businessId === 'shop') business.status = 'paused';
      await assert.rejects(service.list(actor, businessId), { kind: 'not-found' });
      await assert.rejects(service.assign(actor, businessId, id, 'pedidos'), { kind: 'not-found' });
    }
    assert.deepEqual(reads, []);
    assert.deepEqual(writes, []);
  });

  it('rechecks the administrator, current line and enabled destinations at assignment time', async () => {
    const { service, business, lines, writes, published } = setup();
    await service.list(email, 'shop');
    business.boss.email = 'replacement@example.test';
    await assert.rejects(service.assign(email, 'shop', id, 'pedidos'), { kind: 'not-found' });
    business.boss.email = email;
    business.modules = ['turnos'];
    await assert.rejects(service.assign(email, 'shop', id, 'pedidos'), unavailable);
    lines.clear();
    assert.deepEqual(await service.list(email, 'shop'), { connected: false, modules: ['turnos'], total: 0, items: [] });
    await assert.rejects(service.assign(email, 'shop', id, 'turnos'), unavailable);
    assert.deepEqual(writes, []);
    const replacement = { ...line, phoneNumberId: '202' };
    lines.set('shop', replacement);
    await assert.rejects(service.assign(email, 'shop', id, 'turnos'), unavailable);
    assert.deepEqual(writes, [[replacement, id, 'turnos', 'assignment-1', now]]);
    assert.deepEqual(published, []);
  });

  it('records only the server-side assignment id and publishes each winning assignment once', async () => {
    const { service, business, phone, privateContact, writes, published } = setup();
    business.boss.assignmentId = 'current-assignment';
    const race = await Promise.allSettled([
      service.assign(email, 'shop', id, 'turnos'), service.assign(email, 'shop', id, 'turnos'),
    ]);
    assert.deepEqual(race.filter(result => result.status === 'fulfilled'), [{ status: 'fulfilled', value: { assigned: true } }]);
    assert.equal(race.find(result => result.status === 'rejected')?.reason.code, unavailable.code);
    await assert.rejects(service.assign(email, 'shop', id, 'pedidos'), unavailable);
    await assert.rejects(service.assign(email, 'shop', 'c'.repeat(64), 'pedidos'), unavailable);
    assert.deepEqual(await service.assign(email, 'shop', privateContact._id, 'pedidos'), { assigned: true });
    assert.deepEqual(writes[0], [line, id, 'turnos', 'current-assignment', now]);
    assert.deepEqual(writes.at(-1), [line, privateContact._id, 'pedidos', 'current-assignment', now]);
    assert.deepEqual(published, [[phone, { module: 'turnos', ticketId: null }], [privateContact, { module: 'pedidos' }]]);
  });

  it('does not expose messages from another business even on an inconsistent storage read', async () => {
    const { service, entries } = setup();
    entries[0] = { ...entries[0], businessId: 'other' };
    await assert.rejects(service.list(email, 'shop'), unavailable);
  });
});
