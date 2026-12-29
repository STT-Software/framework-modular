import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { WhatsAppNoticeSources, type WhatsAppTurnDelivery, type WhatsAppTurnNotice } from '../../whatsapp/public';
import { BUSINESS_ID, LAURA, MATEO, OTHER_BUSINESS_ID, SOFIA, operationWorld } from '../fakes.spec';
import { InvalidTicketStateError, TicketNotFoundError, ViewNotAllowedError } from '../domain/errors';
import { trackingSnapshot, type TrackingAttempt, type TrackingKey, type TrackingMessage, type TrackingRepository } from '../domain/tracking';
import { SimulatedWhatsAppChannel } from './simulated-whatsapp.channel';
import { TurnosTrackingService } from './turnos-tracking.service';
import { TurnosWhatsAppChannel } from './turnos-whatsapp.channel';
import { toWhatsAppTurnNotice } from './whatsapp-notice';

async function setup() {
  const w = await operationWorld();
  const messages = new Map<string, TrackingMessage>();
  const links = new Map<string, TrackingKey & { expiresAt: Date }>();
  const attempts = new Map<string, TrackingAttempt>();
  const store: TrackingRepository = {
    async recordAttempt({ ticketId }, attempt) { attempts.set(ticketId + '/' + attempt.kind, attempt); },
    async attempts({ ticketId }) {
      return [...attempts].filter(([key]) => key.startsWith(ticketId + '/')).map(([, value]) => value);
    },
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
  return { ...w, tracking, scope, links, messages, channel, attempts, repository: store };
}

const phone = '+12025550123';
const optIn = { customerPhone: phone, whatsappConsent: true };

async function pilot(options: { rejected?: boolean; disabled?: boolean } = {}) {
  const w = await setup();
  const requests: WhatsAppTurnNotice[] = [];
  const receipts: WhatsAppTurnDelivery[] = [];
  const sources = new WhatsAppNoticeSources();
  const config = new ConfigService({
    NODE_ENV: 'test', WHATSAPP_TEST_BUSINESS_ID: BUSINESS_ID,
    WHATSAPP_TEST_TRACKING_ORIGIN: 'https://tracking.example.test/',
    WHATSAPP_TEST_TURNOS_UNTIL: options.disabled ? '' : new Date(w.clock.now().getTime() + 3600000).toISOString(),
  });
  const live = new TurnosWhatsAppChannel(config, w.clock, w.tickets, w.repository, w.channel, {
    async send(request) {
      assert.equal(request.module, 'turnos');
      requests.push(request);
      if (options.rejected) return { status: 'rejected', reason: 'template-required' };
      const requestId = 'req-' + request.event;
      receipts.push({ requestId, event: request.event, mode: 'service', status: 'queued', at: w.clock.now() });
      return { status: 'queued', requestId };
    },
  }, sources, { async forTurn() { return receipts; } });
  const tracking = new TurnosTrackingService(w.ticketService, w.tickets, w.store, w.directory, w.repository, live, w.hub, w.clock);
  live.onModuleInit();
  tracking.onModuleInit();
  const drain = async () => { await tracking.onApplicationShutdown(); tracking.onModuleInit(); };
  return { ...w, tracking, live, requests, receipts, sources, drain };
}

describe('automatic WhatsApp turn notices', () => {
  it('sends creation and first call only, preparing the private link just in time', async () => {
    const w = await pilot();
    await w.issue(w.recogida.id, { customerPhone: phone });
    const ticket = await w.issue(w.caja.id, { ...optIn, note: 'private note' });
    w.clock.advance(5000);
    await w.drain();
    assert.equal(w.requests.length, 1);
    assert.deepEqual(w.requests[0].occurredAt, ticket.createdAt);
    assert.equal(w.links.size, 0);
    const prepared = await w.sources.prepare(w.requests[0]);
    const url = new URL(prepared!.trackingUrl!);
    assert.equal(url.origin + url.pathname, 'https://tracking.example.test/turnos/seguimiento');
    const token = url.hash.slice(1);
    assert.match(token, /^[\w-]{43}$/);
    assert.equal(w.links.has(token), false);
    assert.equal((await w.tracking.customerView(token)).snapshot.code, ticket.code);
    assert.doesNotMatch(JSON.stringify([w.requests, [...w.attempts.values()]]), /trackingUrl|private note|https:/);
    assert.equal([...w.attempts.values()][0].requestId, 'req-turn-created');
    await w.tracking.simulate(w.scope, ticket.id);
    assert.equal(w.requests.length, 1);
    w.clock.advance(1000);
    await w.ticketService.call(w.scope, ticket.id);
    await w.drain();
    await w.ticketService.recall(w.scope, ticket.id);
    await w.drain();
    assert.deepEqual(w.requests.map(r => r.event), ['turn-created', 'turn-called']);
    const call = await w.sources.prepare(w.requests[1]);
    assert.equal(call?.trackingUrl, undefined);
    assert.deepEqual(call?.consentAt, ticket.createdAt);
    assert.equal(await call?.isCurrent?.(), true);
    assert.equal(await prepared?.isCurrent?.(), false);
    assert.equal(await w.sources.prepare(w.requests[0]), null);
    assert.equal(w.links.size, 1);
    w.receipts[0].status = 'delivered';
    const view = await w.tracking.view(w.scope, ticket.id);
    assert.equal(view.simulated, false);
    assert.equal(view.whatsappConsent, true);
    assert.deepEqual(view.notices.map(n => [n.kind, n.status, n.mode]), [['called', 'queued', 'service'], ['created', 'delivered', 'service']]);
    assert.doesNotMatch(JSON.stringify(view), /req-turn|trackingUrl|private note|2025550123/);
    assert.deepEqual(view.messages.map(m => m.kind), ['update', 'recalled']);
    await w.ticketService.noShow(w.scope, ticket.id);
    await w.drain();
    assert.equal(await call?.isCurrent?.(), false);
    assert.equal(await w.sources.prepare(w.requests[1]), null);
    w.live.onModuleDestroy();
    assert.equal(w.sources.has('turnos'), false);
  });

  it('rejects a different business, ticket, event time, recipient, or cancelled turn without minting links', async () => {
    const w = await pilot();
    const ticket = await w.issue(w.caja.id, optIn);
    await w.drain();
    const request = w.requests[0];
    for (const change of [
      { businessId: OTHER_BUSINESS_ID }, { ticketId: 'different' }, { code: 'T-888' },
      { recipient: { kind: 'phone' as const, value: '+12025550124' } }, { occurredAt: new Date(0) },
      { deduplicationKey: 'other' },
    ]) assert.equal(await w.sources.prepare({ ...request, ...change }), null);
    await w.ticketService.cancel(w.scope, ticket.id, null);
    await w.drain();
    assert.equal(await w.sources.prepare(request), null);
    assert.equal(w.links.size, 0);
  });

  it('never revives the first call after a release and another call at the same instant', async () => {
    const w = await pilot();
    const ticket = await w.issue(w.recogida.id, optIn);
    await w.drain();
    const first = await w.ticketService.call(w.scope, ticket.id);
    await w.drain();
    const request = w.requests[1];
    const prepared = await w.sources.prepare(request);
    assert.equal(await prepared?.isCurrent?.(), true);
    const released = await w.tickets.releaseOf(BUSINESS_ID, first.ticket.attendedBy!.operatorId, ticket.id, w.clock.now());
    assert.equal(released?.status, 'waiting');
    const second = await w.ticketService.call(await w.operator(MATEO), ticket.id);
    await w.drain();
    assert.deepEqual(first.ticket.calledAt, second.ticket.calledAt);
    assert.equal(await prepared?.isCurrent?.(), false);
    assert.equal(await w.sources.prepare(request), null);
    assert.deepEqual(w.requests.map(r => r.event), ['turn-created', 'turn-called']);
  });

  it('keeps local simulation as the default and stops dispatching after the pilot deadline', async () => {
    const local = await pilot({ disabled: true });
    await local.issue(local.caja.id, optIn);
    await local.drain();
    assert.equal(local.requests.length, 0);
    assert.equal(local.messages.size, 1);
    const w = await pilot();
    assert.equal(w.live.isLive(OTHER_BUSINESS_ID), false);
    await w.issue(w.caja.id, optIn);
    await w.drain();
    w.clock.advance(3600000);
    assert.equal(w.live.isLive(BUSINESS_ID), false);
    assert.equal(await w.sources.prepare(w.requests[0]), null);
    assert.equal(w.links.size, 0);
  });

  it('shows a rejected request separately from simulated messages and never substitutes another template', async () => {
    const w = await pilot({ rejected: true });
    const ticket = await w.issue(w.caja.id, optIn);
    await w.drain();
    const view = await w.tracking.view(w.scope, ticket.id);
    assert.deepEqual(view.notices, [{ kind: 'created', at: ticket.createdAt, status: 'rejected', reason: 'template-required' }]);
    assert.deepEqual(view.messages, []);
    assert.equal(w.links.size, 0);
  });
});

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
