import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { createConnection, type Connection } from 'mongoose';
import { EventBus } from '../../../platform/events/event-bus';
import type { BusinessAccessView, BusinessDirectory } from '../../businesses/public';
import type { CloudResult, WhatsAppCloudApi } from '../domain/cloud-api';
import { WhatsAppDeliveryChanged, WhatsAppMessageReceived } from '../domain/events';
import type { Line, WhatsAppConnections } from '../domain/queue';
import { INBOX, InboxSchema, MongoWhatsAppQueue, OUTBOX, OutboxSchema } from '../infrastructure/mongo-whatsapp-queue';
import { WhatsAppInboxService } from './whatsapp-inbox.service';
import { WhatsAppTestService } from './whatsapp-test.service';
import { WhatsAppWorker } from './whatsapp.worker';

const uri = process.env.NECTO_TEST_MONGODB_URI;
const shop: Line = { businessId: 'shop', wabaId: '101', phoneNumberId: '201' };
const other: Line = { businessId: 'other', wabaId: '102', phoneNumberId: '202' };
const phone = '+12025550123';
const start = Date.UTC(2026, 11, 28, 12);
const day = 24 * 60 * 60 * 1000;
const unavailable = { code: 'whatsapp-test-unavailable' };
const temporary = { status: 'failed', code: 'meta-130429', retryable: true } as const;

function webhook(line: Line, data: object) {
  const value = { messaging_product: 'whatsapp', metadata: { phone_number_id: line.phoneNumberId }, ...data };
  return { object: 'whatsapp_business_account', entry: [{ id: line.wabaId, changes: [{ field: 'messages', value }] }] };
}

function text(id = 'wamid.in', body = 'Testing', time = start) {
  return { type: 'text', id, from: phone.slice(1), timestamp: String(time / 1000), text: { body } };
}

function setup(queue: MongoWhatsAppQueue) {
  let now = start;
  const clock = { now: () => new Date(now) };
  const lines = new Map([shop, other].map(line => [line.businessId, line]));
  const connections: WhatsAppConnections = {
    async find(id) { return lines.get(id) ?? null; },
    async findByLine(waba, number) {
      return [...lines.values()].find(line => line.wabaId === waba && line.phoneNumberId === number) ?? null;
    },
    async findCredentials(id) {
      const line = lines.get(id);
      return line ? { ...line, accessToken: 'test-only' } : null;
    },
  };
  const business: BusinessAccessView = {
    id: shop.businessId, name: 'Shop', ownerId: 'owner', category: 'retail', categoryOther: null,
    status: 'active', modules: ['pedidos'], boss: { assignmentId: 'boss', name: 'Admin', email: 'admin@example.test' },
  };
  const directory: BusinessDirectory = {
    async find(id) {
      if (id === other.businessId) return { ...business, id };
      return id === business.id ? business : null;
    },
    async findOwned() { return null; },
    async findActiveByBossEmail() { return []; },
  };
  const config = new ConfigService({
    NODE_ENV: 'test', WHATSAPP_TEST_BUSINESS_ID: shop.businessId, WHATSAPP_TEST_WABA_ID: shop.wabaId,
    WHATSAPP_TEST_PHONE_NUMBER_ID: shop.phoneNumberId, WHATSAPP_TEST_RECIPIENT: phone,
    WHATSAPP_GRAPH_VERSION: 'v25.0', WHATSAPP_APP_SECRET: randomUUID(), WHATSAPP_VERIFY_TOKEN: randomUUID(),
    NECTO_WHATSAPP_ENCRYPTION_KEY: 'a'.repeat(64),
  });
  const bus = new EventBus();
  const received: WhatsAppMessageReceived['message'][] = [];
  const delivered: WhatsAppDeliveryChanged['delivery'][] = [];
  bus.subscribe(WhatsAppMessageReceived, event => { received.push(event.message); });
  bus.subscribe(WhatsAppDeliveryChanged, event => { delivered.push(event.delivery); });
  const sends: Parameters<WhatsAppCloudApi['send']>[] = [];
  const results: CloudResult[] = [];
  const cloud: WhatsAppCloudApi = {
    async send(...args) {
      sends.push(args);
      return results.shift() ?? { status: 'accepted', messageId: 'wamid.out' };
    },
  };
  const inbox = new WhatsAppInboxService(connections, queue, clock, directory);
  const tests = new WhatsAppTestService(config, connections, queue, clock);
  const worker = new WhatsAppWorker(queue, connections, directory, tests, cloud, bus, clock);
  const view = () => tests.view(shop.businessId);
  const reply = (id: string) => tests.reply(shop.businessId, id);
  async function queueReply() {
    await inbox.receive(webhook(shop, { messages: [text()] }));
    await worker.tick();
    const entry = (await view()).lastInbound;
    assert.ok(entry?.canReply);
    await reply(entry.id);
    return entry.id;
  }
  const advance = (ms: number) => { now += ms; };
  return {
    lines, business, connections, cloud, worker, inbox, tests, view, reply, queueReply, advance, received, delivered, sends, results,
  };
}

describe('WhatsApp worker and test line (real MongoDB)', { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  const run = randomUUID();
  const inboxName = 'test_whatsapp_worker_in_' + run;
  const outboxName = 'test_whatsapp_worker_out_' + run;
  let db: Connection;
  let queue: MongoWhatsAppQueue;
  before(async () => {
    db = await createConnection(uri!, { serverSelectionTimeoutMS: 5000 }).asPromise();
    type Models = ConstructorParameters<typeof MongoWhatsAppQueue>;
    db.model(INBOX, InboxSchema, inboxName);
    db.model(OUTBOX, OutboxSchema, outboxName);
    queue = new MongoWhatsAppQueue(db.model<unknown, Models[0]>(INBOX), db.model<unknown, Models[1]>(OUTBOX));
    await queue.onModuleInit();
  });
  beforeEach(async () => {
    await Promise.all([db.collection(inboxName).deleteMany({}), db.collection(outboxName).deleteMany({})]);
  });
  after(async () => {
    if (!db) return;
    try {
      await Promise.all([db.collection(inboxName).drop(), db.collection(outboxName).drop()]);
    } finally {
      await db.close();
    }
  });

  it('keeps a replayed inbound pending until an explicit reply and reports delivery only after the matching webhook', async () => {
    const { inbox, worker, received, delivered, sends, view, reply, advance } = setup(queue);
    const payload = webhook(shop, { messages: [text()] });
    await Promise.all([inbox.receive(payload), inbox.receive(payload)]);
    assert.equal((await view()).lastInbound, null);
    await Promise.all([worker.tick(), worker.tick()]);
    assert.deepEqual(received, [{
      businessId: shop.businessId, phoneNumberId: shop.phoneNumberId, messageId: 'wamid.in', occurredAt: new Date(start),
      route: { module: 'pending' }, from: { kind: 'phone', value: phone }, text: 'Testing', replyToMessageId: null,
    }]);
    const initial = await view();
    assert.ok(initial.lastInbound);
    const { id } = initial.lastInbound;
    assert.match(id, /^[a-f0-9]{64}$/);
    assert.deepEqual(initial, {
      enabled: true, ready: true, lastInbound: { id, text: 'Testing', at: new Date(start).toISOString(), canReply: true },
      outbound: null,
    });
    assert.equal(await db.collection(outboxName).countDocuments(), 0);
    await Promise.all([reply(id), reply(id)]);
    assert.equal((await view()).outbound?.status, 'queued');
    assert.equal(sends.length, 0);
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'accepted');
    const [credentials, message, requestId] = sends[0];
    assert.deepEqual(credentials, { ...shop, accessToken: 'test-only' });
    assert.deepEqual(message, {
      recipient: { kind: 'phone', value: phone },
      content: { kind: 'text', text: 'Recibimos tu mensaje de prueba en Necto.', replyToMessageId: 'wamid.in' },
    });
    advance(2000);
    const statuses = [{
      id: 'wamid.out', timestamp: String((start + 2000) / 1000), status: 'delivered', biz_opaque_callback_data: requestId,
    }];
    await inbox.receive(webhook(other, { statuses }));
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'accepted');
    await inbox.receive(webhook(shop, { statuses }));
    await worker.tick();
    await inbox.receive(webhook(shop, { statuses }));
    await inbox.receive(payload);
    await reply(id);
    await worker.tick();
    assert.deepEqual((await view()).outbound, { status: 'delivered', at: new Date(start + 2000).toISOString() });
    assert.equal(sends.length, 1);
    assert.equal(received.length, 1);
    assert.deepEqual(delivered, []); // Test traffic does not belong to Turnos or Pedidos.
  });

  it('never exposes or replies to a different business, sender or BSUID in the test view', async () => {
    const { inbox, worker, tests, view, reply, sends } = setup(queue);
    await inbox.receive(webhook(other, { messages: [text()] }));
    await inbox.receive(webhook(shop, { messages: [
      { ...text('wamid.other'), from: '12025550124' },
      { ...text('wamid.bsuid'), from: undefined, from_user_id: 'US.Example' },
    ] }));
    await worker.tick();
    assert.deepEqual(await tests.view(other.businessId), { enabled: false });
    assert.equal((await view()).lastInbound, null);
    const foreign = await queue.latest(other, phone);
    const wrongPhone = await queue.latest(shop, '+12025550124');
    assert.ok(foreign && wrongPhone);
    await assert.rejects(tests.reply(other.businessId, foreign._id), unavailable);
    await assert.rejects(reply(foreign._id), unavailable);
    await assert.rejects(reply(wrongPhone._id), unavailable);
    await worker.tick();
    assert.equal(sends.length, 0);
  });

  it('rechecks the binding before processing an inbound or dispatching a queued reply', async () => {
    const { queueReply, inbox, lines, worker, view, sends, received } = setup(queue);
    const id = await queueReply();
    await inbox.receive(webhook(shop, { messages: [text('wamid.late', 'After queueing', start + 1000)] }));
    lines.set(shop.businessId, { ...shop, phoneNumberId: '203' });
    await worker.tick();
    assert.equal((await view()).ready, false);
    lines.set(shop.businessId, shop);
    assert.equal((await view()).lastInbound?.id, id);
    assert.equal((await view()).outbound?.status, 'failed');
    assert.equal(received.length, 1);
    assert.equal(sends.length, 0);
  });

  it('stops a queued reply when the business is paused', async () => {
    const { queueReply, business, worker, view, sends } = setup(queue);
    await queueReply();
    business.status = 'paused';
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'failed');
    assert.equal(sends.length, 0);
  });

  it('retains no sender or text for a paused business and never publishes the replay after reactivation', async () => {
    const { inbox, business, worker, view, received } = setup(queue);
    const payload = webhook(shop, { messages: [text('wamid.inactive', 'Private message')] });
    business.status = 'paused';
    await inbox.receive(payload);
    const rows = await db.collection(inboxName).find({}).toArray();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].state, 'ignored');
    assert.deepEqual(rows[0].event, { kind: 'ignored', occurredAt: new Date(start) });
    business.status = 'active';
    await inbox.receive(payload);
    await worker.tick();
    assert.equal((await view()).lastInbound, null);
    assert.deepEqual(received, []);
  });

  it('marks a credential failure before dispatch as failed without saving the exception or sending', async () => {
    const { queueReply, connections, worker, view, advance, sends } = setup(queue);
    const id = await queueReply();
    connections.findCredentials = async () => { throw new Error('private decryption error'); };
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'failed');
    advance(60_000);
    await worker.tick();
    const saved = await queue.findOutgoing(shop, 'test/' + id);
    assert.equal(saved?.status, 'failed');
    assert.equal(saved.code, 'dispatch-preparation-failed');
    assert.equal(saved.attempts, 1);
    assert.doesNotMatch(JSON.stringify(saved), /private decryption error/);
    assert.equal(sends.length, 0);
  });

  it('quarantines an exception from the provider without ever retrying the request', async t => {
    const { queueReply, cloud, worker, view, advance } = setup(queue);
    await queueReply();
    const post = t.mock.method(cloud, 'send', async () => { throw new Error('lost response'); });
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'uncertain');
    advance(day);
    await worker.tick();
    assert.equal(post.mock.callCount(), 1);
  });

  it('blocks a reply as soon as STOP is persisted, even beyond the current batch of 25 incoming jobs', async () => {
    const { queueReply, inbox, worker, view, reply, advance, sends } = setup(queue);
    const id = await queueReply();
    const ahead = Array.from({ length: 25 }, (_, index) => text('wamid.other-' + index));
    await inbox.receive(webhook(other, { messages: ahead }));
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.stop', 'STOP', start + 1000)] }));
    await assert.rejects(reply(id), unavailable);
    await worker.tick();
    assert.equal(await db.collection(inboxName).countDocuments({ state: 'waiting', 'event.messageId': 'wamid.stop' }), 1);
    assert.equal((await queue.findOutgoing(shop, 'test/' + id))?.status, 'failed');
    assert.equal((await view()).lastInbound, null);
    await worker.tick();
    assert.equal((await view()).lastInbound?.canReply, false);
    assert.equal(sends.length, 0);
  });

  it('withdraws a queued reply on opt-out and refuses stale or opted-out admin actions', async () => {
    const { queueReply, inbox, worker, view, reply, advance, sends } = setup(queue);
    const id = await queueReply();
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.stop', '  STOP ', start + 1000)] }));
    await worker.tick();
    const entry = (await view()).lastInbound;
    assert.ok(entry);
    assert.equal(entry.canReply, false);
    await assert.rejects(reply(id), unavailable);
    await assert.rejects(reply(entry.id), unavailable);
    assert.equal((await queue.findOutgoing(shop, 'test/' + id))?.status, 'failed');
    assert.equal(sends.length, 0);
  });

  it('closes the service window at 24 hours, including for a delayed retry', async () => {
    const { queueReply, results, worker, view, reply, advance, sends } = setup(queue);
    const id = await queueReply();
    results.push(temporary);
    advance(day - 30_000);
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'queued');
    advance(30_000);
    await worker.tick();
    assert.equal((await view()).lastInbound?.canReply, false);
    await assert.rejects(reply(id), unavailable);
    assert.equal((await view()).outbound?.status, 'failed');
    assert.equal(sends.length, 1);
  });

  it('reuses the same request on transient rejection and reconciles a lost response without sending again', async () => {
    const { queueReply, results, inbox, worker, view, reply, advance, sends } = setup(queue);
    const id = await queueReply();
    results.push(temporary, { status: 'uncertain', code: 'meta-timeout' });
    await worker.tick();
    advance(29_999);
    await worker.tick();
    assert.equal(sends.length, 1);
    advance(1);
    await worker.tick();
    assert.deepEqual(sends[1], sends[0]);
    assert.equal((await view()).outbound?.status, 'uncertain');
    await reply(id);
    advance(60_000);
    await worker.tick();
    assert.equal(sends.length, 2);
    await inbox.receive(webhook(shop, { statuses: [{
      id: 'wamid.recovered', timestamp: (start + 90_000) / 1000, status: 'delivered', biz_opaque_callback_data: sends[0][2],
    }] }));
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'delivered');
    assert.equal(sends.length, 2);
  });
});
