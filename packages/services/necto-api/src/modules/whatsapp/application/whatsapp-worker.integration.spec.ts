import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { createConnection, type Connection } from 'mongoose';
import { EventBus } from '../../../platform/events/event-bus';
import { FixedClock } from '../../../platform/time/fixed-clock.spec';
import { connectTracking, trackingWorld } from '../../turnos/application/tracking-fakes.spec';
import { BUSINESS_ID } from '../../turnos/fakes.spec';
import type { BusinessAccessView, BusinessDirectory, BusinessModuleAccess } from '../../businesses/public';
import { TEMPLATE_NAMES, type WhatsAppTemplateDirectory } from '../domain/approved-template';
import { WhatsAppNoticeSources } from '../domain/notice-sources';
import type { WhatsAppTurnNotice, WhatsAppOrderNotice } from '../domain/channel';
import type { WhatsAppContact, WhatsAppReply } from '../domain/channel';
import type { CloudResult, WhatsAppCloudApi } from '../domain/cloud-api';
import { WhatsAppDeliveryChanged, WhatsAppMessageReceived } from '../domain/events';
import type { Dispatch, Line, Receipt, WhatsAppConnections } from '../domain/queue';
import type { MenuModule } from '../domain/welcome-menu';
import { WhatsAppConnectionRecord, WhatsAppConnectionSchema } from '../infrastructure/mongo-whatsapp-connection.repository';
import { CONVERSATIONS, ConversationSchema, MongoWhatsAppMenuStore } from '../infrastructure/mongo-whatsapp-menu.store';
import { INBOX, InboxSchema, MongoWhatsAppQueue, OUTBOX, OutboxSchema } from '../infrastructure/mongo-whatsapp-queue';
import { WhatsAppInboxService } from './whatsapp-inbox.service';
import { WhatsAppChannelService } from './whatsapp-channel.service';
import { WhatsAppNoticeService } from './whatsapp-notice.service';
import { WhatsAppPolicyService } from './whatsapp-policy.service';
import {
  MongoWhatsAppPermissionStore, PERMISSIONS, PERMISSION_EVENTS, PermissionSchema, PermissionEventSchema,
} from '../infrastructure/mongo-whatsapp-permission.store';
import { WhatsAppMenuService } from './whatsapp-menu.service';
import { WhatsAppPendingService } from './whatsapp-pending.service';
import { WhatsAppRouter } from './whatsapp-router';
import { WhatsAppTestService } from './whatsapp-test.service';
import { WhatsAppWorker } from './whatsapp.worker';

const uri = process.env.NECTO_TEST_MONGODB_URI;
const shop: Line = { businessId: BUSINESS_ID, wabaId: '101', phoneNumberId: '201' };
const other: Line = { businessId: 'other', wabaId: '102', phoneNumberId: '202' };
const phone = '+12025550123';
const secondPhone = '+12025550124';
// Keep fake time aligned to WhatsApp's seconds and ahead of MongoDB's real TTL cleanup.
const start = Math.floor(Date.now() / 1000) * 1000;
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

function quote(id: string, target: string) {
  return { ...text(id, 'Following up', start + 1000), context: { id: target } };
}

const providerId = (index: number) => index === 0 ? 'wamid.out' : 'wamid.out.' + index;

function setupWorker(
  queue: MongoWhatsAppQueue, menuStore: MongoWhatsAppMenuStore, permissions: MongoWhatsAppPermissionStore,
  clock = new FixedClock(new Date(start).toISOString()),
) {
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
    WHATSAPP_TEST_ADDITIONAL_RECIPIENTS: secondPhone,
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
      return results.shift() ?? { status: 'accepted', messageId: providerId(sends.length - 1) };
    },
  };
  const access: BusinessModuleAccess = {
    async isEnabled(id, module) {
      const found = await directory.find(id);
      return !!found && found.status === 'active' && found.modules.includes(module);
    },
  };
  const templates: WhatsAppTemplateDirectory = {
    async approved(_, event) { return { id: '123', name: TEMPLATE_NAMES[event], language: 'es_CO' }; },
  };
  const sources = new WhatsAppNoticeSources();
  const policy = new WhatsAppPolicyService(permissions, directory, connections, queue, menuStore, clock);
  const notices = new WhatsAppNoticeService(policy, templates, sources, connections, queue, access, clock);
  const inbox = new WhatsAppInboxService(connections, queue, clock, directory, policy);
  const tests = new WhatsAppTestService(config, connections, queue, clock, policy, notices);
  const channel = new WhatsAppChannelService(access, tests);
  const menus = new WhatsAppMenuService(menuStore, connections, tests, directory, clock, policy);
  const router = new WhatsAppRouter(queue, directory, bus, menus);
  const pending = new WhatsAppPendingService(directory, connections, queue, router, clock, menus);
  const worker = new WhatsAppWorker(queue, connections, directory, tests, cloud, bus, clock, router);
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
  const advance = (ms: number) => clock.advance(ms);
  return {
    lines, business, connections, cloud, worker, inbox, pending, tests, menus, view, reply, queueReply,
    clock, advance, received, delivered, sends, results, policy, templates, sources, channel,
  };
}

describe('WhatsApp worker and test line (real MongoDB)', { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  const run = randomUUID();
  const inboxName = 'test_whatsapp_worker_in_' + run;
  const outboxName = 'test_whatsapp_worker_out_' + run;
  const conversationsName = 'test_whatsapp_worker_conversations_' + run;
  const connectionsName = 'test_whatsapp_worker_connections_' + run;
  const permissionName = 'test_whatsapp_worker_permissions_' + run;
  const historyName = 'test_whatsapp_worker_history_' + run;
  const collections = [inboxName, outboxName, conversationsName, connectionsName, permissionName, historyName];
  let db: Connection;
  let queue: MongoWhatsAppQueue;
  let menuStore: MongoWhatsAppMenuStore;
  let permissions: MongoWhatsAppPermissionStore;
  const setup = () => setupWorker(queue, menuStore, permissions);
  before(async () => {
    db = await createConnection(uri!, { serverSelectionTimeoutMS: 5000 }).asPromise();
    type Models = ConstructorParameters<typeof MongoWhatsAppMenuStore>;
    type PermissionModels = ConstructorParameters<typeof MongoWhatsAppPermissionStore>;
    db.model(INBOX, InboxSchema, inboxName);
    db.model(OUTBOX, OutboxSchema, outboxName);
    db.model(CONVERSATIONS, ConversationSchema, conversationsName);
    db.model(WhatsAppConnectionRecord.name, WhatsAppConnectionSchema, connectionsName);
    db.model(PERMISSIONS, PermissionSchema, permissionName);
    db.model(PERMISSION_EVENTS, PermissionEventSchema, historyName);
    const inbox = db.model<unknown, Models[0]>(INBOX);
    const outbox = db.model<unknown, Models[1]>(OUTBOX);
    const conversations = db.model<unknown, Models[2]>(CONVERSATIONS);
    const connections = db.model<unknown, Models[3]>(WhatsAppConnectionRecord.name);
    queue = new MongoWhatsAppQueue(inbox, outbox);
    menuStore = new MongoWhatsAppMenuStore(inbox, outbox, conversations, connections);
    permissions = new MongoWhatsAppPermissionStore(
      db.model<unknown, PermissionModels[0]>(PERMISSIONS), db.model<unknown, PermissionModels[1]>(PERMISSION_EVENTS),
    );
    await Promise.all([queue.onModuleInit(), conversations.init(), connections.init(), permissions.onModuleInit()]);
  });
  beforeEach(async () => {
    await Promise.all(collections.map(name => db.collection(name).deleteMany({})));
    await db.model(WhatsAppConnectionRecord.name).create({
      _id: shop.businessId, wabaId: shop.wabaId, phoneNumberId: shop.phoneNumberId, encryptedAccessToken: 'fixture',
    });
  });
  after(async () => {
    if (!db) return;
    try {
      await Promise.all(collections.map(name => db.collection(name).drop()));
    } finally {
      await db.close();
    }
  });

  describe('Turnos and WhatsApp', () => {
    async function setupTurnos(mode: 'service' | 'template') {
      const world = await trackingWorld();
      world.clock.advance(start - world.clock.now().getTime());
      const app = setupWorker(queue, menuStore, permissions, world.clock);
      app.business.modules = ['turnos'];
      world.consent.record = app.policy.record.bind(app.policy);
      const turns = connectTracking(world, app.channel, app.sources, queue);
      async function incoming(body: string) {
        app.advance(1000);
        const message = text('wamid.' + randomUUID(), body, app.clock.now().getTime());
        await app.inbox.receive(webhook(shop, { messages: [message] }));
        await app.worker.tick();
      }
      if (mode === 'service') {
        app.templates.approved = async () => null;
        await incoming('Quiero sacar un turno');
      }
      async function flush() {
        await turns.drain();
        await app.worker.tick();
      }
      async function issue(whatsappConsent = true) {
        const ticket = await turns.issue(turns.caja.id, { customerPhone: phone, whatsappConsent });
        await flush();
        return ticket;
      }
      const history = async (id: string) => (await turns.tracking.view(turns.scope, id)).notices;
      return { app, turns, incoming, flush, issue, history };
    }

    for (const mode of ['service', 'template'] as const) {
      it(mode + ': creates and calls without consent even with an earlier grant, without sending', async () => {
        const { app, turns, issue, flush, history } = await setupTurnos(mode);
        await app.policy.record({
          businessId: shop.businessId, purpose: 'turnos', decision: 'granted',
          recipient: { kind: 'phone', value: phone }, reference: 'earlier-ticket',
        });
        const ticket = await issue(false);
        assert.equal(ticket.status, 'waiting');
        assert.equal((await turns.ticketService.call(turns.scope, ticket.id)).applied, true);
        await flush();
        assert.deepEqual(await history(ticket.id), []);
        assert.equal(turns.links.size, 0);
        assert.equal(app.sends.length, 0);
      });

      it(mode + ': opens the private creation link, keeps it out of the queue and expires it', async () => {
        const { app, turns, issue, history } = await setupTurnos(mode);
        const ticket = await issue();
        assert.equal(app.sends.length, 1);
        const content = app.sends[0][1].content;
        assert.equal(content.kind, mode === 'service' ? 'text' : 'template');
        const url = new URL(content.kind === 'template' ? content.parameters[1] : content.text.split('\n').at(-1)!);
        assert.equal(url.origin + url.pathname, 'https://tracking.example.test/turnos/seguimiento');
        const token = url.hash.slice(1);
        const { snapshot } = await turns.tracking.customerView(token);
        assert.equal(snapshot.code, ticket.code);
        assert.equal(snapshot.status, 'waiting');
        assert.equal(turns.links.has(token), false);
        assert.equal(JSON.stringify(await db.collection(outboxName).find({}).toArray()).includes(token), false);
        assert.equal((await history(ticket.id))[0].mode, mode);
        app.advance(day);
        await assert.rejects(turns.tracking.customerView(token), { name: 'TicketNotFoundError' });
      });

      it(mode + ': dispatches one call despite concurrent calls, a recall and a local preview', async () => {
        const { app, turns, issue, flush, history } = await setupTurnos(mode);
        const ticket = await issue();
        await turns.tracking.simulate(turns.scope, ticket.id);
        app.advance(1000);
        const call = () => turns.ticketService.call(turns.scope, ticket.id);
        const outcomes = await Promise.all([call(), call()]);
        assert.deepEqual(outcomes.map(result => result.applied).sort(), [false, true]);
        await flush();
        await turns.ticketService.recall(turns.scope, ticket.id);
        await flush();
        assert.equal(app.sends.length, 2);
        assert.doesNotMatch(JSON.stringify(app.sends[1][1].content), /https:/);
        const receipt = webhook(shop, { statuses: [{
          id: providerId(1), timestamp: String(app.clock.now().getTime() / 1000),
          status: 'delivered', biz_opaque_callback_data: app.sends[1][2],
        }] });
        await app.inbox.receive(receipt);
        await app.inbox.receive(receipt);
        await flush();
        assert.deepEqual((await history(ticket.id)).map(n => [n.kind, n.mode, n.status]), [
          ['called', mode, 'delivered'], ['created', mode, 'accepted'],
        ]);
        assert.equal(app.sends.length, 2);
      });

      for (const reason of ['stale-event', 'opted-out']) {
        it(mode + ': stops a pending retry with ' + reason + ' after one dispatch', async () => {
          const { app, turns, incoming, issue, flush, history } = await setupTurnos(mode);
          app.results.push(temporary);
          const ticket = await issue();
          const [pending] = await history(ticket.id);
          assert.equal(pending.nextAttemptAt?.getTime(), app.clock.now().getTime() + 30_000);
          if (reason === 'stale-event') await turns.ticketService.cancel(turns.scope, ticket.id, null);
          else await incoming('BAJA');
          app.advance(30_000);
          await flush();
          const [stopped] = await history(ticket.id);
          assert.equal(stopped.status, 'failed');
          assert.equal(stopped.reason, reason);
          assert.equal(stopped.attempts, 1);
          assert.equal(stopped.nextAttemptAt, undefined);
          assert.equal(app.sends.length, 1);
        });
      }
    }
  });

  async function setupMenu(modules: MenuModule[] = ['turnos', 'pedidos']) {
    const app = setup();
    app.business.modules = modules;
    const email = app.business.boss.email;
    const configure = (enabled: boolean) => app.menus.configure(email, shop.businessId, enabled);
    await configure(true);
    let sequence = 0;
    type Selection = { id: string; title: string; contextId: string };
    function buttons(index = app.sends.length - 1) {
      const content = app.sends[index]?.[1].content;
      assert.equal(content?.kind, 'buttons');
      return content;
    }
    function select(title: string, index = app.sends.length - 1): Selection {
      const button = buttons(index).buttons.find(option => option.title === title);
      assert.ok(button);
      return { id: button.id, title, contextId: providerId(index) };
    }
    async function receive(input: string | Selection, from = phone) {
      app.advance(1000);
      const id = 'wamid.customer.' + ++sequence;
      const base = { id, from: from.slice(1), timestamp: String(app.clock.now().getTime() / 1000) };
      const message = typeof input === 'string' ? { ...base, type: 'text', text: { body: input } } : {
        ...base, type: 'interactive', context: { id: input.contextId },
        interactive: { type: 'button_reply', button_reply: { id: input.id, title: input.title } },
      };
      const payload = webhook(shop, { messages: [message] });
      await app.inbox.receive(payload);
      await app.worker.tick();
      return { id, payload };
    }
    return { ...app, receive, select, buttons, configure, email };
  }

  function noticeFixture() {
    const app = setup();
    app.business.modules = ['turnos', 'pedidos'];
    const recipient = { kind: 'phone', value: phone } as const;
    const base = { businessId: shop.businessId, recipient };
    const grant = (purpose: 'turnos' | 'pedidos', reference = randomUUID()) =>
      app.policy.record({ ...base, purpose, decision: 'granted', reference });
    const ticket = (event: WhatsAppTurnNotice['event'] = 'turn-called'): WhatsAppTurnNotice => ({
      ...base, event, module: 'turnos', code: 'T-24', ticketId: 't1', deduplicationKey: 'once', occurredAt: app.clock.now(),
    });
    const order = (): WhatsAppOrderNotice => ({
      ...base, event: 'order-ready', module: 'pedidos', code: 'P-5', orderId: 'o1', deduplicationKey: 'once', occurredAt: app.clock.now(),
    });
    return { ...app, recipient, grant, ticket, order, email: app.business.boss.email };
  }

  async function turnRequestFixture(message: object = text('wamid.request', 'Quiero sacar un turno')) {
    const app = noticeFixture();
    const approved = app.templates.approved;
    app.templates.approved = async () => null;
    const trackingUrl = 'https://example.test/turnos/seguimiento#private';
    const prepared: WhatsAppTurnNotice['event'][] = [];
    app.sources.register('turnos', async notice => {
      prepared.push(notice.event);
      return notice.event === 'turn-created' ? { trackingUrl } : {};
    });
    await app.inbox.receive(webhook(shop, { messages: [message] }));
    await app.worker.tick();
    return { ...app, approved, trackingUrl, prepared };
  }

  it('quotes one explicit turn request for creation and call without templates or a persisted private link', async () => {
    const { channel, worker, ticket, grant, advance, sends, prepared, trackingUrl } = await turnRequestFixture();
    advance(1000);
    const created = ticket('turn-created');
    assert.deepEqual(await channel.send(created), { status: 'rejected', reason: 'consent-required' });
    await grant('turnos');
    const first = await channel.send(created);
    assert.equal(first.status, 'queued');
    assert.deepEqual(await channel.send(created), { status: 'duplicate', requestId: first.requestId });
    assert.equal((await queue.turnRequest(shop, phone, created.ticketId))?.event.messageId, 'wamid.request');
    assert.deepEqual(prepared, []);
    await worker.tick();
    advance(1000);
    const called = ticket('turn-called');
    const second = await channel.send(called);
    assert.equal(second.status, 'queued');
    await worker.tick();
    assert.deepEqual(await channel.send(called), { status: 'duplicate', requestId: second.requestId });
    assert.deepEqual(prepared, ['turn-created', 'turn-called']);
    assert.equal(sends.length, 2);
    for (const [index, [, message]] of sends.entries()) {
      assert.deepEqual(message.recipient, created.recipient);
      assert.equal(message.content.kind, 'text');
      assert.equal(message.content.replyToMessageId, 'wamid.request');
      assert.ok(message.content.text.includes(created.code));
      assert.equal(message.content.text.includes(trackingUrl), index === 0);
    }
    assert.equal(JSON.stringify(await db.collection(outboxName).find({}).toArray()).includes('#private'), false);
    assert.deepEqual((await queue.forTurn(shop.businessId, created.ticketId)).map(row => [row.requestId, row.event, row.mode, row.status]), [
      [second.requestId, 'turn-called', 'service', 'accepted'], [first.requestId, 'turn-created', 'service', 'accepted'],
    ]);
    const another = { ...ticket('turn-created'), ticketId: 't2', code: 'T-25' };
    assert.deepEqual(await channel.send(another), { status: 'rejected', reason: 'template-required' });
    assert.deepEqual(await queue.forTurn(shop.businessId, another.ticketId), []);
  });

  it('binds one inbound to a single turn when two operators create tickets concurrently', async () => {
    const { grant, channel, ticket, worker, sends, view } = await turnRequestFixture();
    await grant('turnos');
    const first = ticket('turn-created');
    const second = { ...first, ticketId: 't2', code: 'T-25' };
    const results = await Promise.all([channel.send(first), channel.send(second)]);
    assert.equal(results.filter(result => result.status === 'queued').length, 1);
    assert.equal(results.filter(result => result.status === 'rejected').length, 1);
    const winner = results[0].status === 'queued' ? first : second;
    assert.equal((await queue.latest(shop, phone))?.serviceTurnId, winner.ticketId);
    assert.equal((await view()).lastInbound?.canReply, false);
    await worker.tick();
    assert.equal(sends.length, 1);
    const content = sends[0][1].content;
    assert.equal(content.kind, 'text');
    assert.ok(content.text.includes(winner.code));
  });

  it('does not use a greeting, quoted request or request assigned to orders as a turn service conversation', async () => {
    const { grant, channel, ticket, inbox, worker, pending, email, advance, sends } = await turnRequestFixture(text('wamid.hi', 'Hola'));
    await grant('turnos');
    const blocked = { status: 'rejected', reason: 'template-required' };
    assert.deepEqual(await channel.send(ticket('turn-created')), blocked);
    advance(1000);
    const quoted = { ...text('wamid.quoted', 'Quiero sacar un turno', start + 1000), context: { id: 'wamid.hi' } };
    await inbox.receive(webhook(shop, { messages: [quoted] }));
    await worker.tick();
    await grant('turnos');
    assert.deepEqual(await channel.send(ticket('turn-created')), blocked);
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.order', 'Quiero sacar un turno', start + 2000)] }));
    await worker.tick();
    const entry = await queue.latest(shop, phone);
    assert.ok(entry);
    await pending.assign(email, shop.businessId, entry._id, 'pedidos');
    await grant('turnos');
    const created = ticket('turn-created');
    assert.deepEqual(await channel.send(created), blocked);
    // A delayed webhook cannot retroactively turn an existing ticket into a customer-initiated conversation.
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.late', 'Quiero sacar un turno', start + 2000)] }));
    await worker.tick();
    assert.equal((await channel.send(created)).status, 'rejected');
    assert.deepEqual(await queue.forTurn(shop.businessId, created.ticketId), []);
    assert.equal(sends.length, 0);
  });

  it('blocks a queued turn service response after an opt-out before dispatch', async () => {
    const { grant, channel, ticket, inbox, worker, sends, advance, delivered, prepared } = await turnRequestFixture();
    await grant('turnos');
    assert.equal((await channel.send(ticket('turn-created'))).status, 'queued');
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.stop', 'BAJA', start + 1000)] }));
    await worker.tick();
    assert.equal(sends.length, 0);
    assert.deepEqual(prepared, []);
    assert.ok(delivered.some(row => row.status === 'failed' && row.code === 'opted-out'));
    assert.deepEqual(await channel.send(ticket()), { status: 'rejected', reason: 'opted-out' });
  });

  it('expires a queued service response at 24 hours without changing its mode and uses a template for a new call', async () => {
    const { grant, channel, ticket, worker, advance, sends, delivered, templates, approved } = await turnRequestFixture();
    await grant('turnos');
    const created = ticket('turn-created');
    assert.equal((await channel.send(created)).status, 'queued');
    templates.approved = approved;
    advance(day);
    await worker.tick();
    assert.equal(sends.length, 0);
    assert.ok(delivered.some(row => row.status === 'failed' && row.code === 'service-window-closed'));
    assert.equal((await channel.send(ticket())).status, 'queued');
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.deepEqual(sends[0][1].content, { kind: 'template', name: 'turno_llamado', language: 'es_CO', parameters: [created.code] });
    assert.deepEqual((await queue.forTurn(shop.businessId, created.ticketId)).map(row => [row.mode, row.status, row.reason]), [
      ['template', 'accepted', undefined], ['service', 'failed', 'service-window-closed'],
    ]);
  });

  it('preserves the server time of a turn decision on transaction retry without overriding a later opt-out', async () => {
    const { policy, email, grant, advance, recipient, clock } = noticeFixture();
    await grant('turnos');
    const decision = {
      businessId: shop.businessId, recipient, purpose: 'turnos', decision: 'granted', reference: 'turn-retry',
    } as const;
    const at = clock.now();
    advance(1000);
    await policy.revoke(email, shop.businessId, phone, 'all');
    advance(1000);
    await policy.record(decision, at);
    const result = await policy.lookup(email, shop.businessId, phone);
    assert.equal(result.blocked, true);
    assert.equal(result.permissions[0].status, 'revoked');
    await assert.rejects(policy.record(decision, new Date(clock.now().getTime() + 1)), { kind: 'invalid' });
  });

  it('keeps a customer-initiated conversation separate from opt-in and the two purposes separate from each other', async () => {
    const { policy, email, inbox, worker, channel, grant, ticket, order, sources, sends, advance } = noticeFixture();
    sources.register('turnos', async () => ({}));
    await inbox.receive(webhook(shop, { messages: [text()] }));
    await worker.tick();
    assert.equal((await policy.lookup(email, shop.businessId, phone)).windowEndsAt, new Date(start + day).toISOString());
    assert.deepEqual(await channel.send(ticket()), { status: 'rejected', reason: 'consent-required' });
    await grant('turnos');
    assert.deepEqual(await channel.send(order()), { status: 'rejected', reason: 'consent-required' });
    const view = await policy.lookup(email, shop.businessId, phone);
    assert.equal(view.permissions[0].source, 'turnos-form');
    assert.equal(view.permissions[1].status, 'unknown');
    assert.equal(JSON.stringify(view).includes(phone), false);
    assert.equal((await policy.lookup(email, other.businessId, phone)).permissions[0].status, 'unknown');
    await assert.rejects(policy.revoke('other@example.test', shop.businessId, phone, 'all'), { kind: 'not-found' });
    advance(day);
    assert.equal((await policy.lookup(email, shop.businessId, phone)).windowEndsAt, null);
    assert.equal((await channel.send(ticket())).status, 'queued');
    assert.equal((await channel.send(ticket())).status, 'duplicate');
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.deepEqual(sends[0][1].content, { kind: 'template', name: 'turno_llamado', language: 'es_CO', parameters: ['T-24'] });
  });

  it('requires an approved template and a registered source, and rechecks approval before sending', async () => {
    const { grant, templates, sources, order, channel, worker, sends, delivered } = noticeFixture();
    const approved = templates.approved;
    await grant('pedidos');
    assert.deepEqual(await channel.send(order()), { status: 'rejected', reason: 'channel-unavailable' });
    sources.register('pedidos', async () => ({}));
    templates.approved = async () => null;
    assert.deepEqual(await channel.send(order()), { status: 'rejected', reason: 'template-required' });
    templates.approved = approved;
    assert.equal((await channel.send(order())).status, 'queued');
    templates.approved = async () => ({ id: 'replacement', name: 'pedido_listo', language: 'es_CO' });
    await worker.tick();
    assert.equal(sends.length, 0);
    assert.ok(delivered.some(item => item.status === 'failed' && item.code === 'template-required'));
  });

  it('rejects a free-form response exactly at expiry and opens a new window only on the next customer message', async () => {
    const { policy, email, inbox, worker, channel, pending, advance, sends } = noticeFixture();
    await inbox.receive(webhook(shop, { messages: [text()] }));
    await worker.tick();
    const [row] = (await queue.listPending(shop, 5)).items;
    await pending.assign(email, shop.businessId, row._id, 'pedidos');
    const reply: WhatsAppReply = {
      businessId: shop.businessId, module: 'pedidos', event: 'reply', recipient: { kind: 'phone', value: phone },
      phoneNumberId: shop.phoneNumberId, conversationId: 'id', replyToMessageId: 'wamid.in', text: 'Your order is ready',
      occurredAt: new Date(start), deduplicationKey: 'reply',
    };
    advance(day - 1);
    assert.equal((await channel.send(reply)).status, 'queued');
    advance(1);
    await worker.tick();
    assert.equal(sends.length, 0);
    assert.deepEqual(await channel.send({ ...reply, occurredAt: new Date(start + day) }),
      { status: 'rejected', reason: 'template-required' });
    assert.equal((await policy.lookup(email, shop.businessId, phone)).windowEndsAt, null);
    await inbox.receive(webhook(shop, { messages: [text('wamid.new', 'Hello', start + day)] }));
    await worker.tick();
    assert.equal((await policy.lookup(email, shop.businessId, phone)).windowEndsAt, new Date(start + 2 * day).toISOString());
    assert.deepEqual(await channel.send(reply), { status: 'rejected', reason: 'stale-event' });
  });

  it('never persists tracking links and asks for a new one at each attempt', async () => {
    const { grant, sources, ticket, channel, worker, sends, advance, results } = noticeFixture();
    await grant('turnos');
    let links = 0;
    sources.register('turnos', async notice => notice.ticketId === 't1'
      ? { trackingUrl: 'https://example.test/private/' + ++links } : null);
    results.push(temporary);
    assert.equal((await channel.send(ticket('turn-created'))).status, 'queued');
    assert.equal(links, 0);
    await worker.tick();
    advance(30_000);
    await worker.tick();
    assert.deepEqual(sends.map(([, msg]) => msg.content.kind === 'template' && msg.content.parameters[1]),
      ['https://example.test/private/1', 'https://example.test/private/2']);
    assert.equal(JSON.stringify(await db.collection(outboxName).find({}).toArray()).includes('/private/'), false);
  });

  it('stops a service retry after a signed opt-out and counts only actual dispatches', async () => {
    const { grant, ticket, channel, worker, sends, results, advance, inbox, clock } = await turnRequestFixture();
    await grant('turnos');
    results.push(temporary);
    const creation = ticket('turn-created');
    assert.equal((await channel.send(creation)).status, 'queued');
    await worker.tick();
    const history = () => queue.forTurn(shop.businessId, creation.ticketId);
    const [pending] = await history();
    assert.equal(pending.attempts, 1);
    assert.equal(pending.nextAttemptAt?.getTime(), start + 30_000);
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.stop', 'BAJA', clock.now().getTime())] }));
    advance(29_000);
    await worker.tick();
    advance(day);
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.deepEqual(await history(), [{
      requestId: pending.requestId, event: 'turn-created', mode: 'service', status: 'failed',
      attempts: 1, reason: 'opted-out', at: new Date(start + 30_000),
    }]);
  });

  it('checks a turn again after preparing the retry and hides internal response data from its history', async () => {
    const { grant, sources, ticket, channel, worker, sends, results, advance } = noticeFixture();
    let open = true;
    sources.register('turnos', async () => {
      const prepared = { trackingUrl: 'https://example.test/secret', isCurrent: async () => open };
      if (sends.length) open = false;
      return prepared;
    });
    await grant('turnos');
    results.push(temporary);
    const created = ticket('turn-created');
    const result = await channel.send(created);
    assert.equal(result.status, 'queued');
    await worker.tick();
    advance(30_000);
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.deepEqual(await queue.forTurn(shop.businessId, created.ticketId), [{
      requestId: result.requestId, event: 'turn-created', mode: 'template', status: 'failed',
      attempts: 1, reason: 'stale-event', at: new Date(start + 30_000),
    }]);
  });

  for (const timing of ['already applied', 'in the inbox'] as const) {
    it('does not resend when a delivery is ' + timing + ' during preparation of a retry', async () => {
      const { grant, sources, ticket, channel, worker, sends, delivered, results, advance, inbox } = noticeFixture();
      await grant('turnos');
      sources.register('turnos', async () => {
        if (sends.length) {
          const requestId = sends[0][2];
          const messageId = 'wamid.delayed';
          if (timing === 'already applied') {
            await queue.receipt(shop, {
              kind: 'status', wabaId: shop.wabaId, phoneNumberId: shop.phoneNumberId, messageId, requestId,
              status: 'delivered', occurredAt: new Date(start + 20_000),
            });
          } else {
            await inbox.receive(webhook(shop, { statuses: [{
              id: messageId, timestamp: (start + 20_000) / 1000, status: 'delivered', biz_opaque_callback_data: requestId,
            }] }));
          }
        }
        return {};
      });
      results.push(temporary);
      const called = ticket('turn-called');
      const result = await channel.send(called);
      assert.equal(result.status, 'queued');
      await worker.tick();
      advance(30_000);
      await worker.tick();
      await worker.tick();
      assert.equal(sends.length, 1);
      if (timing === 'in the inbox') assert.deepEqual(delivered.map(d => d.status), ['delivered']);
      assert.deepEqual(await queue.forTurn(shop.businessId, called.ticketId), [{
        requestId: result.requestId, event: 'turn-called', mode: 'template', status: 'delivered',
        attempts: 1, at: new Date(start + 20_000),
      }]);
    });
  }

  it('keeps a withdrawal effective for the old turn when another ticket grants permission on the same phone', async () => {
    const { grant, policy, email, sources, ticket, channel, worker, sends, advance, clock } = noticeFixture();
    await grant('turnos');
    const original = clock.now();
    advance(1000);
    await policy.revoke(email, shop.businessId, phone, 'turnos');
    advance(1000);
    await grant('turnos');
    const fresh = clock.now();
    advance(1000);
    await grant('turnos');
    sources.register('turnos', async notice => ({ consentAt: notice.ticketId === 't1' ? original : fresh }));
    const oldCall = ticket();
    const newCall = { ...ticket(), ticketId: 't2', code: 'T-25' };
    await channel.send(oldCall);
    await channel.send(newCall);
    await worker.tick();
    const [old] = await queue.forTurn(shop.businessId, oldCall.ticketId);
    assert.equal(old.reason, 'opted-out');
    assert.equal(old.attempts, 0);
    assert.equal(sends.length, 1);
    assert.equal((await queue.forTurn(shop.businessId, newCall.ticketId))[0].status, 'accepted');
  });

  it('does not restart an earlier attempt after revocation, a replayed form or a fresh grant', async () => {
    const { grant, sources, ticket, channel, worker, sends, advance, results, policy, email, delivered } = noticeFixture();
    const reference = randomUUID();
    await grant('turnos', reference);
    sources.register('turnos', async () => ({}));
    results.push(temporary);
    const first = ticket();
    await channel.send(first);
    await worker.tick();
    advance(1000);
    await policy.revoke(email, shop.businessId, phone, 'turnos');
    advance(1000);
    await grant('turnos', reference);
    assert.deepEqual(await channel.send(ticket()), { status: 'rejected', reason: 'opted-out' });
    await grant('turnos');
    assert.deepEqual(await channel.send(first), { status: 'rejected', reason: 'stale-event' });
    advance(30_000);
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.ok(delivered.some(item => item.status === 'failed' && item.code === 'stale-event'));
  });

  it('blocks template jobs as soon as a signed opt-out reaches the inbox, before the worker handles it', async () => {
    const { policy, email, grant, order, channel, sources, inbox, worker, sends, advance, view } = noticeFixture();
    await grant('turnos');
    await grant('pedidos');
    sources.register('pedidos', async () => ({}));
    assert.equal((await channel.send(order())).status, 'queued');
    advance(1000);
    const stop = webhook(shop, { messages: [text('wamid.optout', 'No quiero recibir más mensajes', start + 1000)] });
    await Promise.all([inbox.receive(stop), inbox.receive(stop)]);
    assert.equal((await policy.lookup(email, shop.businessId, phone)).blocked, true);
    assert.equal(await db.collection(historyName).countDocuments({ source: 'whatsapp' }), 1);
    assert.deepEqual(await channel.send(order()), { status: 'rejected', reason: 'opted-out' });
    await worker.tick();
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.after', 'Hola', start + 2000)] }));
    await worker.tick();
    assert.equal((await view()).lastInbound?.canReply, false);
    assert.equal(sends.length, 0);
    advance(1000);
    await grant('pedidos');
    const active = await policy.lookup(email, shop.businessId, phone);
    assert.equal(active.blocked, false);
    assert.deepEqual(active.permissions.map(item => item.status), ['revoked', 'granted']);
  });

  it('rechecks the register after preparing the notice and blocks the menu after an off-channel opt-out', async () => {
    const { policy, email, grant, ticket, channel, sources, worker, sends, advance, inbox, menus } = noticeFixture();
    await grant('turnos');
    sources.register('turnos', async () => {
      advance(1000);
      await policy.revoke(email, shop.businessId, phone, 'all');
      return {};
    });
    assert.equal((await channel.send(ticket())).status, 'queued');
    await worker.tick();
    await menus.configure(email, shop.businessId, true);
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.blocked', 'Hola', start + 2000)] }));
    await worker.tick();
    assert.equal(sends.length, 0);
    assert.equal((await queue.latest(shop, phone))?.menuState, 'opted-out');
    advance(1000);
    await grant('turnos');
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.fresh', 'Hola', start + 4000)] }));
    await worker.tick();
    assert.equal(sends[0]?.[1].content.kind, 'buttons');
  });

  it('greets once, follows the selected module, switches on Menú and resets on Finalizar', async () => {
    const { receive, buttons, select, sends, received, delivered, inbox, worker, view, reply } = await setupMenu();
    const hello = await receive('Hola');
    assert.equal(sends.length, 1);
    assert.deepEqual(sends[0][1].recipient, { kind: 'phone', value: phone });
    assert.equal(buttons().replyToMessageId, hello.id);
    assert.match(buttons().text, /Shop/);
    assert.deepEqual(buttons().buttons.map(button => button.title), ['Turnos', 'Pedidos', 'Asesor']);
    const admin = await view();
    assert.ok(admin.lastInbound);
    assert.equal(admin.lastInbound.menuState, 'menu');
    assert.equal(admin.lastInbound.canReply, false);
    assert.equal(admin.outbound?.status, 'accepted');
    await assert.rejects(reply(admin.lastInbound.id), unavailable);
    assert.equal(received.length, 0);
    await inbox.receive(hello.payload);
    await worker.tick();
    assert.equal(sends.length, 1);

    const tap = await receive(select('Pedidos'));
    assert.equal(sends.length, 2);
    const confirmation = sends[1][1].content;
    assert.equal(confirmation.kind, 'text');
    assert.equal(confirmation.replyToMessageId, tap.id);
    assert.match(confirmation.text, /Pedidos.*Menú.*Finalizar/);
    assert.equal((await queue.latest(shop, phone))?.menuState, 'pedidos');
    assert.equal((await view()).lastInbound?.menuState, 'pedidos');
    await inbox.receive(tap.payload);
    await worker.tick();
    assert.equal(sends.length, 2);
    const order = await receive('Lo quiero para mañana');
    assert.equal(received.find(item => item.messageId === order.id)?.route.module, 'pedidos');
    assert.equal(sends.length, 2);
    await receive('Menú');
    await receive(select('Turnos'));
    const ticket = await receive('¿Cuánto falta?');
    assert.equal(received.find(item => item.messageId === ticket.id)?.route.module, 'turnos');
    const finish = await receive('Finalizar');
    assert.equal((await queue.latest(shop, phone))?.menuState, 'closed');
    const goodbye = sends.at(-1)?.[1].content;
    assert.equal(goodbye?.kind, 'text');
    assert.equal(goodbye.replyToMessageId, finish.id);
    assert.match(goodbye.text, /finalizada/i);
    const next = await receive('Hola');
    assert.equal(buttons().replyToMessageId, next.id);
    assert.deepEqual(delivered, []);
  });

  it('isolates menu choices between allowed contacts and never sends to an unlisted phone', async () => {
    const { receive, select, sends, received } = await setupMenu();
    await receive('Hola');
    const first = select('Turnos');
    await receive('Hola', secondPhone);
    const second = select('Pedidos');
    await receive(first);
    await receive(second, secondPhone);
    const own = await receive('Consulta sobre la espera');
    const another = await receive('Tengo otra pregunta', secondPhone);
    assert.equal(received.find(item => item.messageId === own.id)?.route.module, 'turnos');
    assert.equal(received.find(item => item.messageId === another.id)?.route.module, 'pedidos');
    assert.deepEqual(sends.map(([, message]) => message.recipient.value), [phone, secondPhone, phone, secondPhone]);
    const unlisted = await receive('Hola', '+12025550125');
    assert.equal(sends.length, 4);
    assert.ok(!received.some(item => item.messageId === unlisted.id));
  });

  it('groups advisor follow-ups privately, closes the whole request and welcomes the next conversation', async () => {
    const { receive, select, sends, received, pending, email, buttons } = await setupMenu();
    await receive('Hola');
    await receive(select('Asesor'));
    await receive('Tengo una duda');
    const beforeFollowUp = await pending.list(email, shop.businessId);
    assert.equal(beforeFollowUp.total, 1);
    await receive('Es sobre los horarios');
    await assert.rejects(pending.close(email, shop.businessId, beforeFollowUp.items[0].id), {
      code: 'whatsapp-pending-unavailable',
    });
    assert.deepEqual(received, []);
    assert.equal(sends.length, 2);
    const page = await queue.listPending(shop, 20);
    assert.equal(page.total, 1);
    const [group] = page.items;
    assert.ok(group.advisorGroup);
    assert.equal(group.messageCount, 3);
    assert.match(group.event.text, /Tengo una duda\nEs sobre los horarios/);
    assert.equal((await pending.list(email, shop.businessId)).total, 1);
    await pending.close(email, shop.businessId, group._id);
    assert.equal((await queue.listPending(shop, 20)).total, 0);
    assert.deepEqual(received, []);
    const next = await receive('Hola');
    assert.equal(buttons().replyToMessageId, next.id);
  });

  it('assigns the entire advisor request once and keeps later messages in that module', async () => {
    const { receive, received, pending, email, sends } = await setupMenu();
    const request = await receive('Quiero hablar con un asesor');
    const question = await receive('¿Atienden los domingos?');
    assert.equal(received.length, 0);
    const { items } = await pending.list(email, shop.businessId);
    assert.equal(items.length, 1);
    await pending.assign(email, shop.businessId, items[0].id, 'pedidos');
    await assert.rejects(pending.assign(email, shop.businessId, items[0].id, 'turnos'), {
      code: 'whatsapp-pending-unavailable',
    });
    assert.equal((await pending.list(email, shop.businessId)).total, 0);
    const later = await receive('¿Y los sábados?');
    assert.deepEqual(received.map(item => [item.messageId, item.route.module]), [
      [request.id, 'pedidos'], [question.id, 'pedidos'], [later.id, 'pedidos'],
    ]);
    assert.equal(sends.length, 1);
  });

  it('honors STOP without an automatic acknowledgment or a new prompt on the next greeting', async () => {
    const { receive, sends, received, advance } = await setupMenu();
    await receive('Hola');
    await receive(' STOP ');
    advance(day);
    await receive('Hola');
    assert.equal(sends.length, 1);
    assert.deepEqual(received, []);
    assert.equal((await queue.latest(shop, phone))?.menuState, 'opted-out');
  });

  it('opens the sole enabled module directly and omits disabled options when asked for the menu', async () => {
    const { receive, buttons, received, sends } = await setupMenu(['pedidos']);
    await receive('Hola');
    assert.equal(sends[0][1].content.kind, 'text');
    assert.equal((await queue.latest(shop, phone))?.menuState, 'pedidos');
    const followUp = await receive('¿Cuánto cuesta?');
    assert.equal(received.find(item => item.messageId === followUp.id)?.route.module, 'pedidos');
    await receive('Menú');
    assert.deepEqual(buttons().buttons.map(button => button.title), ['Pedidos', 'Asesor']);
  });

  it('expires the previous module and never selects from a button belonging to an old or different conversation', async () => {
    const { receive, select, advance, buttons, received } = await setupMenu();
    await receive('Hola');
    const original = select('Turnos');
    await receive('Hola', secondPhone);
    const foreign = await receive(original, secondPhone);
    assert.ok(!received.some(item => item.messageId === foreign.id));
    assert.notEqual((await queue.latest(shop, secondPhone))?.menuState, 'turnos');
    await receive(original);
    assert.equal((await queue.latest(shop, phone))?.menuState, 'turnos');
    advance(day);
    const hello = await receive('Hola');
    assert.equal(buttons().replyToMessageId, hello.id);
    const stale = await receive(original);
    assert.ok(!received.some(item => item.messageId === stale.id));
    assert.notEqual((await queue.latest(shop, phone))?.menuState, 'turnos');
  });

  it('requires the ID, displayed title and quoted provider ID to match the same current prompt', async () => {
    const { receive, select, buttons, received } = await setupMenu();
    await receive('Hola');
    for (const invalid of [{ id: 'arbitrary' }, { title: 'Pedidos' }, { contextId: 'wamid.unknown' }]) {
      const attempt = await receive({ ...select('Turnos'), ...invalid });
      assert.equal(buttons().replyToMessageId, attempt.id);
      assert.equal((await queue.latest(shop, phone))?.menuState, 'menu');
    }
    assert.deepEqual(received, []);
  });

  it('does not send a delayed retry or handle new greetings automatically once the menu is disabled', async () => {
    const { receive, configure, worker, results, sends, advance, received } = await setupMenu();
    results.push(temporary);
    await receive('Hola');
    assert.equal(sends.length, 1);
    await configure(false);
    advance(30_000);
    await worker.tick();
    const after = await receive('Hola');
    assert.equal(sends.length, 1);
    assert.deepEqual(received, []);
    assert.ok((await queue.listPending(shop, 5)).items.some(item => item.event.messageId === after.id));
  });

  it('keeps an opt-out received while disabled across activation, repeated greetings and manual test attempts', async () => {
    const { receive, configure, view, reply, sends } = await setupMenu();
    await configure(false);
    await receive('Baja por favor');
    await receive('Hola');
    const { lastInbound } = await view();
    assert.ok(lastInbound);
    assert.equal(lastInbound.canReply, false);
    await assert.rejects(reply(lastInbound.id), unavailable);
    await configure(true);
    await receive('Menú');
    assert.equal(sends.length, 0);
  });

  it('sends one welcome for a burst of greetings that preceded the first menu', async () => {
    const { inbox, advance, worker, sends, buttons } = await setupMenu();
    advance(2000);
    await inbox.receive(webhook(shop, { messages: [
      text('wamid.hi1', 'Hola', start + 1000), text('wamid.hi2', '¿Hay alguien?', start + 2000),
    ] }));
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.equal(buttons().replyToMessageId, 'wamid.hi2');
    assert.equal((await queue.listPending(shop, 5)).total, 0);
  });

  it('prefers a valid ticket quote over the current module, keeps its reference and respects explicit controls', async () => {
    const { receive, advance, inbox, worker, received, sends, buttons } = await setupMenu();
    const route = { module: 'turnos', ticketId: 'ticket-9' } as const;
    await sentMessage('wamid.ticket', { module: 'turnos', route });
    await receive('Quiero hacer un pedido');
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [quote('wamid.re', 'wamid.ticket')] }));
    await worker.tick();
    await receive('¿Cuánto tiempo me queda?');
    assert.deepEqual(received.map(item => item.route), [{ module: 'pedidos' }, route, route]);
    assert.equal(sends.length, 1);
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [{
      ...text('wamid.control', 'Menú', start + 4000), context: { id: 'wamid.ticket' },
    }] }));
    await worker.tick();
    assert.equal(buttons().replyToMessageId, 'wamid.control');
    assert.equal(received.length, 3);
  });

  it('limits previews to the current administrator and enabled options without storing data or activating the pilot', async () => {
    const { menus, business, sends } = setup();
    const { email } = business.boss;
    const id = shop.businessId;
    const preview = (messages: unknown[]) => menus.preview(email, id, messages);
    assert.deepEqual((await menus.settings(email, id)).modules, ['pedidos']);
    assert.equal((await preview([{ text: 'Hola' }])).state, 'pedidos');
    assert.equal((await preview([{ text: 'Menú' }, { choice: 'advisor' }])).state, 'advisor');
    for (const messages of [[], [{ choice: 'pedidos' }], [{ text: 'Menú' }, { choice: 'turnos' }],
      [{ text: 'Hola', phone: '123' }], [{ text: '  ' }], [null], [{ text: 'x'.repeat(301) }], Array(21).fill({ text: 'x' })]) {
      await assert.rejects(preview(messages), { kind: 'invalid' });
    }
    const foreign = 'other@example.test';
    await assert.rejects(menus.configure(foreign, id, true), { kind: 'not-found' });
    await assert.rejects(menus.preview(foreign, id, [{ text: 'Hola' }]), { kind: 'not-found' });
    await assert.rejects(menus.configure(email, other.businessId, true), { kind: 'conflict' });
    assert.equal((await menus.settings(email, id)).enabled, false);
    assert.equal(sends.length, 0);
    for (const name of [inboxName, outboxName, conversationsName]) assert.equal(await db.collection(name).countDocuments(), 0);
  });

  async function sentMessage(
    messageId: string,
    { recipient = { kind: 'phone', value: phone }, ...source }: Pick<Dispatch, 'module' | 'route'> & { recipient?: WhatsAppContact },
    status: 'accepted' | Receipt['status'] = 'accepted',
    line: Line = shop,
  ) {
    const now = new Date(start);
    const result = await queue.enqueue({
      ...line, ...source, key: 'notice/' + messageId,
      message: {
        recipient,
        content: { kind: 'template', name: 'test_notice', language: 'es', parameters: [] },
      },
    }, now);
    assert.equal(result.status, 'queued');
    const job = await queue.takeOutgoing(now);
    assert.ok(job);
    assert.equal(job._id, result.requestId);
    const accepted = await queue.finishOutgoing(job, { status: 'accepted', messageId }, now);
    assert.equal(accepted?.status, 'accepted');
    if (status === 'accepted') return;
    const receipt = await queue.receipt(line, {
      kind: 'status', wabaId: line.wabaId, phoneNumberId: line.phoneNumberId, messageId, status, occurredAt: now,
    });
    assert.ok(receipt && receipt !== 'unmatched');
    assert.equal(receipt.status, status);
  }

  it('persists and publishes each resolved ticket, order and conversation once across retries and restarts', async () => {
    const { business, inbox, worker, received } = setup();
    business.modules = ['turnos', 'pedidos'];
    const references = [
      ['accepted', { module: 'turnos', ticketId: 'ticket-1' }],
      ['sent', { module: 'pedidos', orderId: 'order-2' }],
      ['delivered', { module: 'pedidos', conversationId: 'conversation-3' }],
      ['read', { module: 'turnos', ticketId: 'ticket-4' }],
    ] as const;
    for (const [status, route] of references) {
      await sentMessage('wamid.' + status, { module: route.module, route }, status);
    }
    const messages = references.map(([status]) => quote('wamid.reply-' + status, 'wamid.' + status));
    const payload = webhook(shop, { messages });
    await Promise.all([inbox.receive(payload), inbox.receive(payload)]);
    await worker.tick();
    assert.equal(received.length, references.length);
    for (const [status, route] of references) {
      const messageId = 'wamid.reply-' + status;
      const published = received.find(message => message.messageId === messageId);
      assert.deepEqual(published?.route, route);
      assert.equal(published?.replyToMessageId, 'wamid.' + status);
      assert.deepEqual((await db.collection(inboxName).findOne({ 'event.messageId': messageId }))?.route, route);
    }
    assert.deepEqual(await queue.listPending(shop, 10), { items: [], total: 0 });
    const restarted = setup();
    restarted.business.modules = business.modules;
    await restarted.inbox.receive(payload);
    await restarted.worker.tick();
    assert.deepEqual(restarted.received, []);
  });

  it('keeps unresolved, disabled, failed, test and out-of-scope quotes private even with just one module', async () => {
    const { inbox, worker, received } = setup();
    const order = { module: 'pedidos', route: { module: 'pedidos', orderId: 'order-1' } } as const;
    await sentMessage('wamid.disabled', { module: 'turnos', route: { module: 'turnos', ticketId: 'ticket' } });
    await sentMessage('wamid.test', { module: 'test' });
    await sentMessage('wamid.unrouted', { module: 'pedidos' });
    await sentMessage('wamid.failed', order, 'failed');
    await sentMessage('wamid.shop', order, 'accepted', { ...shop, businessId: other.businessId });
    await sentMessage('wamid.account', order, 'accepted', { ...shop, wabaId: other.wabaId });
    await sentMessage('wamid.line', order, 'accepted', { ...shop, phoneNumberId: other.phoneNumberId });
    await sentMessage('wamid.contact', order);
    const messages = [
      text('wamid.no-quote'),
      ...['unknown', 'disabled', 'test', 'unrouted', 'failed', 'shop', 'account', 'line']
        .map(ref => quote('wamid.reply-' + ref, 'wamid.' + ref)),
      { ...quote('wamid.wrong-phone', 'wamid.contact'), from: '12025550124' },
      { ...quote('wamid.wrong-bsuid', 'wamid.contact'), from: undefined, from_user_id: 'US.Another' },
    ];
    await inbox.receive(webhook(shop, { messages }));
    await worker.tick();
    assert.deepEqual(received, []);
    const page = await queue.listPending(shop, 2);
    assert.equal(page.items.length, 2);
    assert.equal(page.total, messages.length);
    const all = await queue.listPending(shop, 20);
    assert.deepEqual(all.items.map(item => item.event.messageId).sort(), messages.map(item => item.id).sort());
    assert.equal((await queue.listPending(other, 20)).total, 0);
  });

  it('matches an opaque BSUID only to the same BSUID on the original line', async () => {
    const { inbox, worker, received } = setup();
    const route = { module: 'pedidos', conversationId: 'conversation' } as const;
    await sentMessage('wamid.to-bsuid', { module: route.module, route, recipient: { kind: 'bsuid', value: 'US.Example' } });
    await inbox.receive(webhook(shop, { messages: [
      { ...quote('wamid.match', 'wamid.to-bsuid'), from: undefined, from_user_id: 'US.Example' },
      { ...quote('wamid.different', 'wamid.to-bsuid'), from: undefined, from_user_id: 'US.Other' },
    ] }));
    await worker.tick();
    assert.equal(received.length, 1);
    assert.deepEqual(received[0].route, route);
    assert.deepEqual(received[0].from, { kind: 'bsuid', value: 'US.Example' });
    assert.deepEqual((await queue.listPending(shop, 1)).items.map(row => row.event.messageId), ['wamid.different']);
  });

  it('keeps the latest text available for the test after assignment and only routes later quotes by the same sender', async () => {
    const { inbox, worker, view, received } = setup();
    await inbox.receive(webhook(shop, { messages: [text()] }));
    await worker.tick();
    assert.deepEqual(received, []);
    const [entry] = (await queue.listPending(shop, 1)).items;
    assert.ok(entry);
    const initial = await view();
    assert.equal(initial.lastInbound?.id, entry._id);
    const assignments = await Promise.all(['admin-1', 'admin-2'].map(actor =>
      queue.assignPending(shop, entry._id, 'pedidos', actor, new Date(start))));
    assert.equal(assignments.filter(Boolean).length, 1);
    assert.equal((await queue.listPending(shop, 1)).total, 0);
    assert.equal((await queue.latest(shop, phone))?._id, entry._id);
    const restarted = setup();
    assert.deepEqual(await restarted.view(), initial);
    await restarted.reply(entry._id);
    await restarted.worker.tick();
    assert.equal(restarted.sends.length, 1);
    assert.equal((await restarted.view()).outbound?.status, 'accepted');
    const sameContact = quote('wamid.same', 'wamid.in');
    const wrongContact = { ...quote('wamid.other-contact', 'wamid.in'), from: '12025550124' };
    await restarted.inbox.receive(webhook(shop, { messages: [sameContact, wrongContact] }));
    await restarted.worker.tick();
    assert.equal(restarted.received.length, 1);
    assert.equal(restarted.received[0].messageId, sameContact.id);
    assert.deepEqual(restarted.received[0].route, { module: 'pedidos' });
    assert.deepEqual((await queue.listPending(shop, 5)).items.map(row => row.event.messageId), [wrongContact.id]);
  });

  it('allows an order reply only after an administrator assigns the text and preserves the conversation for the next quote', async () => {
    const { business, inbox, pending, worker, tests, received, delivered, sends, advance } = setup();
    business.modules = ['turnos', 'pedidos'];
    await inbox.receive(webhook(shop, { messages: [text()] }));
    await worker.tick();
    const input: WhatsAppReply = {
      businessId: shop.businessId, phoneNumberId: shop.phoneNumberId, module: 'pedidos', event: 'reply',
      conversationId: 'thread-1', recipient: { kind: 'phone', value: phone }, text: 'Ready for pickup',
      replyToMessageId: 'wamid.in', deduplicationKey: 'order-reply', occurredAt: new Date(start),
    };
    const stale = { status: 'rejected', reason: 'stale-event' };
    assert.deepEqual(await tests.enqueue('orders/1', input), stale);
    const staff = business.boss.email;
    const [entry] = (await pending.list(staff, shop.businessId)).items;
    const attempts = await Promise.allSettled([1, 2].map(() => pending.assign(staff, shop.businessId, entry.id, 'pedidos')));
    assert.equal(attempts.filter(attempt => attempt.status === 'fulfilled').length, 1);
    assert.deepEqual(received.map(item => item.route), [{ module: 'pedidos' }]);
    assert.equal((await tests.enqueue('orders/1', input)).status, 'queued');
    assert.equal((await tests.enqueue('orders/1', input)).status, 'duplicate');
    await worker.tick();
    assert.equal(sends.length, 1);
    assert.equal(delivered[0]?.status, 'accepted');
    advance(1000);
    await inbox.receive(webhook(shop, { messages: [quote('wamid.follow-up', 'wamid.out')] }));
    await worker.tick();
    assert.equal(received.length, 2);
    assert.deepEqual(received[1].route, { module: 'pedidos', conversationId: input.conversationId });
    assert.equal((await queue.listPending(shop, 5)).total, 0);
    assert.deepEqual(await tests.enqueue('orders/2', {
      ...input, replyToMessageId: 'wamid.follow-up', conversationId: 'different-thread',
    }), stale);

    advance(1000);
    await inbox.receive(webhook(shop, { messages: [text('wamid.turn', 'My ticket', start + 2000)] }));
    await worker.tick();
    const [turn] = (await queue.listPending(shop, 5)).items;
    assert.ok(await queue.assignPending(shop, turn._id, 'turnos', 'admin', new Date(start + 2000)));
    assert.deepEqual(await tests.enqueue('orders/3', { ...input, replyToMessageId: 'wamid.turn' }), stale);
    await worker.tick();
    assert.equal(sends.length, 1);
  });

  it('keeps a quote pending when the same ID identifies an assigned inbound and a conflicting outbound', async () => {
    const { business, inbox, worker, received } = setup();
    business.modules = ['turnos', 'pedidos'];
    await inbox.receive(webhook(shop, { messages: [text('wamid.ambiguous')] }));
    await worker.tick();
    const [entry] = (await queue.listPending(shop, 1)).items;
    assert.ok(await queue.assignPending(shop, entry._id, 'pedidos', 'admin', new Date(start)));
    await sentMessage('wamid.ambiguous', { module: 'turnos', route: { module: 'turnos', ticketId: 'ticket' } });
    await inbox.receive(webhook(shop, { messages: [quote('wamid.unclear', 'wamid.ambiguous')] }));
    await worker.tick();
    assert.deepEqual(received, []);
    assert.deepEqual((await queue.listPending(shop, 5)).items.map(row => row.event.messageId), ['wamid.unclear']);
  });

  it('keeps a replayed inbound pending until an explicit reply and reports delivery only after the matching webhook', async () => {
    const { inbox, worker, received, delivered, sends, view, reply, advance } = setup();
    const payload = webhook(shop, { messages: [text()] });
    await Promise.all([inbox.receive(payload), inbox.receive(payload)]);
    assert.equal((await view()).lastInbound, null);
    await Promise.all([worker.tick(), worker.tick()]);
    assert.deepEqual(received, []);
    const pending = await queue.listPending(shop, 10);
    assert.equal(pending.total, 1);
    assert.equal(pending.items[0].event.messageId, 'wamid.in');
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
    assert.deepEqual(received, []);
    assert.deepEqual(delivered, []); // Test traffic does not belong to Turnos or Pedidos.
  });

  it('never exposes or replies to a different business, sender or BSUID in the test view', async () => {
    const { inbox, worker, tests, view, reply, sends } = setup();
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
    const { queueReply, inbox, lines, worker, view, sends, received } = setup();
    const id = await queueReply();
    await inbox.receive(webhook(shop, { messages: [text('wamid.late', 'After queueing', start + 1000)] }));
    lines.set(shop.businessId, { ...shop, phoneNumberId: '203' });
    await worker.tick();
    assert.equal((await view()).ready, false);
    lines.set(shop.businessId, shop);
    assert.equal((await view()).lastInbound?.id, id);
    assert.equal((await view()).outbound?.status, 'failed');
    assert.deepEqual(received, []);
    assert.equal(sends.length, 0);
  });

  it('stops a queued reply when the business is paused', async () => {
    const { queueReply, business, worker, view, sends } = setup();
    await queueReply();
    business.status = 'paused';
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'failed');
    assert.equal(sends.length, 0);
  });

  it('retains no sender or text for a paused business and never publishes the replay after reactivation', async () => {
    const { inbox, business, worker, view, received } = setup();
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
    const { queueReply, connections, worker, view, advance, sends } = setup();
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
    const { queueReply, cloud, worker, view, advance } = setup();
    await queueReply();
    const post = t.mock.method(cloud, 'send', async () => { throw new Error('lost response'); });
    await worker.tick();
    assert.equal((await view()).outbound?.status, 'uncertain');
    advance(day);
    await worker.tick();
    assert.equal(post.mock.callCount(), 1);
  });

  it('blocks a reply as soon as STOP is persisted, even beyond the current batch of 25 incoming jobs', async () => {
    const { queueReply, inbox, worker, view, reply, advance, sends } = setup();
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
    const { queueReply, inbox, worker, view, reply, advance, sends } = setup();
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
    const { queueReply, results, worker, view, reply, advance, sends } = setup();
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
    const { queueReply, results, inbox, worker, view, reply, advance, sends } = setup();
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
