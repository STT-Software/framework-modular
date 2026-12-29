import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { WhatsAppTurnNotice } from '../../whatsapp/public';
import { LAURA, MATEO, SOFIA, operationWorld } from '../fakes.spec';
import { InvalidTicketStateError, TicketNotFoundError, ViewNotAllowedError } from '../domain/errors';
import { trackingSnapshot, type TrackingKey, type TrackingMessage, type TrackingRepository } from '../domain/tracking';
import { SimulatedWhatsAppChannel } from '../infrastructure/simulated-whatsapp.channel';
import { TurnosTrackingService } from './turnos-tracking.service';
import { toWhatsAppTurnNotice } from './whatsapp-notice';

async function setup() {
  const w = await operationWorld();
  const messages = new Map<string, TrackingMessage>();
  const links = new Map<string, TrackingKey & { expiresAt: Date }>();
  const store: TrackingRepository = {
    async record({ ticketId }, key, message) {
      const id = ticketId + '/' + key;
      if (messages.has(id)) return false;
      messages.set(id, message);
      return true;
    },
    async history({ ticketId }) {
      return [...messages].filter(([key]) => key.startsWith(ticketId + '/')).map(([, value]) => value);
    },
    async saveLink(key, hash, expiresAt) { links.set(hash, { ...key, expiresAt }); },
    async resolveLink(hash, now) {
      const record = links.get(hash);
      return record && now < record.expiresAt ? record : null;
    },
  };
  const channel = new SimulatedWhatsAppChannel(store);
  const tracking = new TurnosTrackingService(w.ticketService, w.tickets, w.store, w.directory, store, channel, w.hub, w.clock);
  const scope = await w.operator(LAURA);
  return { ...w, tracking, scope, links, messages, channel };
}

describe('customer turn tracking', () => {
  it('maps only automatic creation and call to the shared WhatsApp contract, leaving simulation local', async () => {
    const w = await setup();
    const notices: WhatsAppTurnNotice[] = [];
    w.channel.deliver = async delivery => {
      const notice = toWhatsAppTurnNotice(delivery);
      if (notice) notices.push(notice);
      return false;
    };
    w.tracking.onModuleInit();
    const drain = async () => { await w.tracking.onApplicationShutdown(); w.tracking.onModuleInit(); };
    await w.issue(w.recogida.id);
    const ticket = await w.issue(w.caja.id, { customerPhone: '+12025550123', whatsappConsent: true, note: 'private' });
    await w.issue(w.recogida.id, { customerPhone: '+12025550123', whatsappConsent: false });
    await drain();
    await w.tracking.simulate(w.scope, ticket.id);
    await w.ticketService.call(w.scope, ticket.id);
    await drain();
    await w.ticketService.recall(w.scope, ticket.id);
    await w.tracking.onApplicationShutdown();
    assert.deepEqual(notices.map(n => [n.event, n.deduplicationKey]), [
      ['turn-created', 'created'], ['turn-called', 'called/2'],
    ]);
    for (const notice of notices) {
      assert.equal(notice.businessId, ticket.businessId);
      assert.equal(notice.ticketId, ticket.id);
      assert.equal(notice.code, ticket.code);
      assert.deepEqual(notice.recipient, { kind: 'phone', value: '+12025550123' });
      assert.doesNotMatch(JSON.stringify(notice), /private|snapshot|text|token/);
    }
    assert.equal(w.messages.size, 1);
  });

  it('follows a manual reorder and estimates each parallel slot from the first call', async () => {
    const w = await setup();
    const issue = () => w.issue(w.recogida.id);
    const a = await issue(), b = await issue(), c = await issue(), d = await issue();
    await w.issue(w.caja.id);
    const read = async () => (await w.tracking.view(w.scope, d.id)).snapshot;
    const avg = w.recogida.averageMinutes;
    assert.equal((await read()).estimatedMinutes, 3 * avg);
    await w.ticketService.move(w.scope, d.id, a.id);
    assert.equal((await read()).ahead, 0);
    assert.equal((await read()).estimatedMinutes, null);
    await w.ticketService.move(w.scope, d.id, null);
    await w.ticketService.call(w.scope, a.id);
    w.clock.advance(60000);
    assert.equal((await read()).estimatedMinutes, 3 * avg - 1);
    await w.ticketService.call(await w.operator(MATEO), b.id);
    assert.equal((await read()).estimatedMinutes, avg);
    assert.deepEqual((await read()).serving, [a.code, b.code]);
    await w.ticketService.cancel(w.scope, c.id, null);
    assert.equal((await read()).estimatedMinutes, Math.max(1, avg - 1));
  });

  it('records milestones once, even without any customer or staff screen open', async () => {
    const w = await setup();
    const issue = () => w.issue(w.caja.id);
    const a = await issue(), b = await issue(), c = await issue();
    w.tracking.onModuleInit();
    const d = await w.issue(w.caja.id, { customerPhone: '+573001234567' });
    const drain = async () => { await w.tracking.onApplicationShutdown(); w.tracking.onModuleInit(); };
    await drain();
    for (const t of [a, b, c, d]) {
      await w.ticketService.call(w.scope, t.id);
      await drain();
      if (t !== d) await w.ticketService.noShow(w.scope, t.id);
    }
    await w.tracking.onApplicationShutdown();
    const { messages } = await w.tracking.view(w.scope, d.id);
    assert.deepEqual(messages.map(m => m.kind), ['created', 'approaching', 'next', 'called']);
    assert.ok(messages[1].text.includes(a.code));
    assert.ok(messages[1].text.includes('2 personas'));
    assert.match(messages[3].text, /¡Es tu turno!/);
    assert.doesNotMatch(JSON.stringify(messages), /3001234567/);
  });

  it('keeps a simulation idempotent, scoped and independent from the ticket history', async () => {
    const w = await setup();
    const ticket = await w.issue(w.caja.id);
    const mateo = await w.operator(MATEO);
    w.channel.deliver = async () => assert.fail('A manual simulation must never invoke the dispatch channel');
    await assert.rejects(w.tracking.view(mateo, ticket.id), TicketNotFoundError);
    await assert.rejects(w.tracking.link(mateo, ticket.id), TicketNotFoundError);
    await assert.rejects(w.tracking.simulate(await w.operator(SOFIA), ticket.id), ViewNotAllowedError);
    assert.equal((await w.tracking.simulate(w.scope, ticket.id)).recorded, true);
    assert.equal((await w.tracking.simulate(w.scope, ticket.id)).recorded, false);
    assert.deepEqual(await w.ticketService.get(w.scope, ticket.id), ticket);
    await w.ticketService.cancel(w.scope, ticket.id, null);
    await assert.rejects(w.tracking.simulate(w.scope, ticket.id), InvalidTicketStateError);
    await assert.rejects(w.tracking.link(w.scope, ticket.id), InvalidTicketStateError);
  });

  it('exposes only the customer projection for a limited time, including a final state', async () => {
    const w = await setup();
    const ticket = await w.issue(w.caja.id, { customerName: 'Test Name', customerPhone: '+573001234567', note: 'private' });
    const { token } = await w.tracking.link(w.scope, ticket.id);
    assert.equal(w.links.has(token), false);
    const result = await w.tracking.customerView(token);
    assert.deepEqual(Object.keys(result).sort(), ['businessName', 'snapshot']);
    assert.deepEqual(Object.keys(result.snapshot).sort(), ['ahead', 'code', 'estimatedMinutes', 'queue', 'serving', 'status']);
    assert.doesNotMatch(JSON.stringify(result), /Test Name|3001234567|private/);
    await w.ticketService.call(w.scope, ticket.id);
    assert.equal((await w.tracking.customerView(token)).snapshot.status, 'attending');
    await w.ticketService.noShow(w.scope, ticket.id);
    assert.equal((await w.tracking.customerView(token)).snapshot.status, 'no-show');
    w.clock.advance(24 * 3600_000);
    await assert.rejects(w.tracking.customerView(token), TicketNotFoundError);
    await assert.rejects(w.tracking.customerView('bad'), TicketNotFoundError);
  });

  it('never promises zero minutes for a service running past its average', () => {
    const waiting = { id: 'b', code: '2', status: 'waiting' as const, queueName: 'A', calledAt: null };
    const result = trackingSnapshot(waiting, { name: 'A', averageMinutes: 5 }, [
      { id: 'a', code: '1', status: 'attending', calledAt: new Date(0) }, waiting,
    ], new Date(10 * 60000));
    assert.equal(result.estimatedMinutes, 1);
  });
});
