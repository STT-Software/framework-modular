import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createConnection, type Connection } from 'mongoose';
import type { WhatsAppTurnNotice } from '../domain/channel';
import type { Dispatch, InboundText, Line, Receipt } from '../domain/queue';
import { requestKey } from '../domain/request';
import { INBOX, InboxSchema, MongoWhatsAppQueue, OUTBOX, OutboxSchema } from './mongo-whatsapp-queue';

const uri = process.env.NECTO_TEST_MONGODB_URI;
type QueueModels = ConstructorParameters<typeof MongoWhatsAppQueue>;
const at = (ms = 0) => new Date(Date.UTC(2026, 11, 28) + ms);
const shop: Line = { businessId: 'shop', phoneNumberId: '11', wabaId: '101' };
const other: Line = { businessId: 'other', phoneNumberId: '22', wabaId: '202' };
const customer = { kind: 'phone', value: '+12025550123' } as const;
const messageId = 'wamid.shared';
const event: InboundText = {
  kind: 'text', wabaId: shop.wabaId, phoneNumberId: shop.phoneNumberId, messageId, occurredAt: at(),
  from: customer, text: 'Private customer text', replyToMessageId: null,
};
const dispatch: Dispatch = {
  ...shop, module: 'pedidos', key: 'reply-1',
  message: { recipient: customer, content: { kind: 'text', text: 'Ready', replyToMessageId: messageId } },
};
function turnNotice(line: Line, ticketId: string, event: WhatsAppTurnNotice['event']): Dispatch {
  const request: WhatsAppTurnNotice = {
    businessId: line.businessId, module: 'turnos', ticketId, event, code: 'P-001',
    deduplicationKey: 'once', occurredAt: at(), recipient: customer,
  };
  return {
    ...line, key: requestKey(request), module: 'turnos', route: { module: 'turnos', ticketId },
    notice: { request, permissionVersion: 'private', templateId: '123' },
    message: { recipient: customer, content: {
      kind: 'template', name: event === 'turn-created' ? 'turno_creado' : 'turno_llamado', language: 'es', parameters: ['P-001'],
    } },
  };
}
function receipt(status: Receipt['status'], ms = 0): Receipt {
  return { kind: 'status', wabaId: shop.wabaId, phoneNumberId: shop.phoneNumberId, messageId, status, occurredAt: at(ms) };
}

describe('MongoWhatsAppQueue (real MongoDB)', { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  // Claims scan the whole queue. Keep every worker in this suite away from other collections.
  const run = randomUUID();
  const inboxName = 'test_whatsapp_inbox_' + run;
  const outboxName = 'test_whatsapp_outbox_' + run;
  let db: Connection;
  let queue: MongoWhatsAppQueue;
  const worker = () => new MongoWhatsAppQueue(
    db.model<unknown, QueueModels[0]>(INBOX), db.model<unknown, QueueModels[1]>(OUTBOX),
  );

  before(async () => {
    db = await createConnection(uri!, { serverSelectionTimeoutMS: 5000 }).asPromise();
    db.model(INBOX, InboxSchema, inboxName);
    db.model(OUTBOX, OutboxSchema, outboxName);
    queue = worker();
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

  async function startSend(input = dispatch) {
    const result = await queue.enqueue(input, at());
    assert.equal(result.status, 'queued');
    const job = await queue.takeOutgoing(at());
    assert.ok(job);
    assert.equal(job._id, result.requestId);
    assert.equal(job.status, 'sending');
    return job;
  }

  it('deduplicates racing deliveries, reclaims expired work and rejects a stale worker after restart', async () => {
    await Promise.all(Array.from({ length: 8 }, () => worker().saveEvent(shop, event, at())));
    const claims = await Promise.all([queue.takeEvent(at()), worker().takeEvent(at())]);
    const [first] = claims.filter(job => job !== null);
    assert.ok(first);
    assert.equal(first.attempts, 1);
    assert.equal(claims.filter(Boolean).length, 1);
    const restarted = worker();
    await restarted.saveEvent(shop, event, at(1000));
    assert.equal(await restarted.takeEvent(at(59_999)), null);
    const next = await restarted.takeEvent(at(60_000));
    assert.ok(next);
    assert.equal(next._id, first._id);
    assert.equal(next.attempts, 2);
    assert.equal(await queue.finishEvent(first, 'done', at(60_000)), false);
    assert.equal(await restarted.finishEvent(next, 'pending', at(60_000)), true);
    await worker().saveEvent({ ...shop, businessId: other.businessId }, event, at(120_000));
    assert.equal(await worker().takeEvent(at(120_000)), null);
    assert.equal((await queue.latest(shop, customer.value))?._id, first._id);
    for (const line of [{ ...shop, businessId: 'other' }, { ...shop, phoneNumberId: '22' }, { ...shop, wabaId: '202' }]) {
      assert.equal(await queue.latest(line, customer.value), null);
    }
  });

  it('guards pending assignments by line, keeps the first decision on replay and audits the administrator', async () => {
    await queue.saveEvent(shop, event, at());
    const job = await queue.takeEvent(at());
    assert.ok(job);
    assert.equal(await queue.assignPending(shop, job._id, 'pedidos', 'early', at()), null);
    assert.ok(await queue.finishEvent(job, 'pending', at()));
    for (const line of [{ ...shop, businessId: 'other' }, { ...shop, phoneNumberId: '22' }, { ...shop, wabaId: '202' }]) {
      assert.deepEqual(await queue.listPending(line, 20), { total: 0, items: [] });
      assert.equal(await queue.assignPending(line, job._id, 'pedidos', 'foreign', at()), null);
    }
    const assigned = await worker().assignPending(shop, job._id, 'turnos', 'boss-assignment', at(1000));
    assert.deepEqual(assigned?.route, { module: 'turnos', ticketId: null });
    await queue.saveEvent(shop, event, at(2000));
    assert.equal(await queue.assignPending(shop, job._id, 'pedidos', 'another', at(3000)), null);
    const saved = await db.collection(inboxName).findOne({ businessId: shop.businessId });
    assert.equal(saved?.assignedBy, 'boss-assignment');
    assert.deepEqual(saved?.assignedAt, at(1000));
    assert.deepEqual(saved?.route, assigned?.route);
    assert.deepEqual(await queue.listPending(shop, 20), { total: 0, items: [] });
    assert.equal(await queue.takeEvent(at(4000)), null);
  });

  it('keeps distinct receipt stages and lines while deduplicating each concurrent replay', async () => {
    const events = [receipt('sent'), receipt('delivered'), receipt('read'), receipt('failed')];
    await Promise.all(events.flatMap(item => [
      queue.saveEvent(shop, item, at()), worker().saveEvent(shop, item, at(1)),
    ]));
    await queue.saveEvent(other, { ...receipt('sent'), wabaId: other.wabaId, phoneNumberId: other.phoneNumberId }, at());
    const rows = await db.collection(inboxName).find({}).toArray();
    assert.equal(rows.length, 5);
    assert.deepEqual(rows.filter(row => row.businessId === shop.businessId).map(row => row.event.status).sort(),
      ['delivered', 'failed', 'read', 'sent']);
    assert.equal(rows.find(row => row.businessId === other.businessId)?.event.messageId, messageId);
  });

  it('redacts unknown lines and never assigns their replays to a later owner', async () => {
    await queue.saveEvent(null, event, at());
    await worker().saveEvent(shop, event, at(1));
    const rows = await db.collection(inboxName).find({}).toArray();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].state, 'ignored');
    assert.equal(rows[0].businessId, undefined);
    assert.deepEqual(rows[0].event, { kind: 'ignored', occurredAt: at() });
    assert.ok(!JSON.stringify(rows[0]).includes(customer.value));
    assert.ok(!JSON.stringify(rows[0]).includes(event.text));
    assert.equal(await queue.takeEvent(at(1)), null);
  });

  it('delays unmatched receipts and stops after eight attempts, including after replay', async () => {
    const item = receipt('sent');
    await queue.saveEvent(shop, item, at());
    let ms = 0;
    for (let attempt = 1; attempt <= 8; attempt++) {
      const job = await worker().takeEvent(at(ms));
      assert.ok(job);
      assert.equal(job.attempts, attempt);
      assert.equal(await queue.finishEvent(job, 'retry', at(ms)), true);
      ms += 1000 * 2 ** attempt;
      assert.equal(await queue.takeEvent(at(ms - 1)), null);
    }
    await queue.saveEvent(shop, item, at(ms));
    assert.equal(await worker().takeEvent(at(ms)), null);
    assert.equal((await db.collection(inboxName).findOne({}))?.state, 'unmatched');
  });

  it('allocates one request and one sender per business key under races, isolated by line', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => worker().enqueue(dispatch, at())));
    assert.equal(results.filter(r => r.status === 'queued').length, 1);
    assert.equal(results.filter(r => r.status === 'duplicate').length, 7);
    const jobs = await Promise.all([queue.takeOutgoing(at()), worker().takeOutgoing(at())]);
    const first = jobs.find(job => job !== null);
    assert.ok(first);
    assert.equal(jobs.filter(Boolean).length, 1);
    assert.ok(results.every(r => r.status !== 'rejected' && r.requestId === first._id));
    assert.deepEqual(await worker().enqueue({ ...dispatch, phoneNumberId: '99' }, at()),
      { status: 'rejected', reason: 'line-mismatch' });
    const second = await startSend({ ...dispatch, ...other });
    assert.notEqual(second._id, first._id);
    for (const job of [first, second]) {
      assert.equal((await queue.finishOutgoing(job, { status: 'accepted', messageId }, at()))?.status, 'accepted');
    }
    const foreign = { ...receipt('read'), wabaId: other.wabaId, phoneNumberId: other.phoneNumberId, requestId: first._id };
    assert.equal(await worker().receipt(other, foreign), 'unmatched');
    await worker().receipt(shop, receipt('read'));
    assert.equal((await queue.findOutgoing(shop, dispatch.key))?.status, 'read');
    assert.equal((await queue.findOutgoing(other, dispatch.key))?.status, 'accepted');
  });

  it('projects a single current status per turn notice, including late receipts and failures', async () => {
    const creation = turnNotice(shop, 'ticket', 'turn-created');
    const created = await startSend(creation);
    const read = () => worker().forTurn(shop.businessId, 'ticket');
    assert.deepEqual(await read(), [{ requestId: created._id, event: 'turn-created', mode: 'template', status: 'sending', attempts: 0, at: at() }]);
    assert.equal(await queue.beginDispatch(created, at()), 'send');
    await queue.finishOutgoing(created, { status: 'accepted', messageId }, at(1));
    assert.deepEqual(await read(), [{ requestId: created._id, event: 'turn-created', mode: 'template', status: 'accepted', attempts: 1, at: at(1) }]);
    await queue.receipt(shop, receipt('read', 5));
    await queue.receipt(shop, receipt('sent', 3));
    assert.equal((await queue.enqueue(creation, at(6))).status, 'duplicate');
    const called = await queue.enqueue(turnNotice(shop, 'ticket', 'turn-called'), at(7));
    assert.equal(called.status, 'queued');
    const job = await queue.takeOutgoing(at(8));
    assert.ok(job);
    assert.equal(await queue.beginDispatch(job, at(8)), 'send');
    await queue.finishOutgoing(job, { status: 'failed', code: 'private-provider-code', retryable: false }, at(9));
    assert.deepEqual(await read(), [
      { requestId: called.requestId, event: 'turn-called', mode: 'template', status: 'failed', attempts: 1, at: at(9) },
      { requestId: created._id, event: 'turn-created', mode: 'template', status: 'read', attempts: 1, at: at(5) },
    ]);
  });

  it('isolates turn history by business, ticket, module and matching route without disclosing the payload', async () => {
    const valid = turnNotice(shop, 'ticket', 'turn-created');
    const first = await queue.enqueue(valid, at());
    assert.equal(first.status, 'queued');
    await queue.enqueue(turnNotice(other, 'ticket', 'turn-created'), at());
    await queue.enqueue(turnNotice(shop, 'another', 'turn-created'), at());
    await queue.enqueue({ ...valid, key: 'wrong-module', module: 'pedidos' }, at());
    await queue.enqueue({ ...valid, key: 'wrong-route', route: { module: 'turnos', ticketId: 'another' } }, at());
    await queue.enqueue({ ...valid, key: 'wrong-owner', notice: turnNotice(other, 'ticket', 'turn-created').notice }, at());
    await queue.enqueue({ ...valid, key: 'manual', notice: undefined }, at());
    assert.deepEqual(await queue.forTurn(shop.businessId, 'ticket'), [
      { requestId: first.requestId, event: 'turn-created', mode: 'template', status: 'queued', attempts: 0, at: at() },
    ]);
    assert.deepEqual(await queue.forTurn(other.businessId, 'another'), []);
    assert.deepEqual(await queue.forTurn(shop.businessId, ''), []);
  });

  it('allows a single live lease to start sending and ignores a receipt for an unsent notice', async () => {
    const created = turnNotice(shop, 'ticket', 'turn-created');
    const result = await queue.enqueue(created, at());
    assert.equal(result.status, 'queued');
    assert.equal(await queue.receipt(shop, { ...receipt('delivered'), requestId: result.requestId }), null);
    const job = await queue.takeOutgoing(at());
    assert.ok(job);
    assert.equal(await worker().beginDispatch({ ...job, ...other }, at()), 'skip');
    assert.equal(await worker().beginDispatch({ ...job, attempts: 2 }, at()), 'skip');
    const claims = await Promise.all([queue.beginDispatch(job, at()), worker().beginDispatch(job, at())]);
    assert.deepEqual(claims.sort(), ['send', 'skip']);
    const expired = await startSend(turnNotice(shop, 'second', 'turn-called'));
    assert.equal(await worker().beginDispatch(expired, at(60_000)), 'skip');
  });

  it('cancels a scheduled retry on a late receipt for the same line, even across restarts', async () => {
    for (const status of ['sent', 'delivered', 'read', 'failed'] as const) {
      const job = await startSend(turnNotice(shop, status, 'turn-created'));
      assert.equal(await queue.beginDispatch(job, at()), 'send');
      await queue.finishOutgoing(job, { status: 'failed', retryable: true, code: 'meta-130429' }, at(5));
      assert.deepEqual(await queue.forTurn(shop.businessId, status), [{
        requestId: job._id, event: 'turn-created', mode: 'template', status: 'queued', attempts: 1, at: at(5), nextAttemptAt: at(30_005),
      }]);
      const callback = { ...receipt(status, 10), messageId: 'wamid.' + status, requestId: job._id };
      assert.equal(await worker().receipt(other, callback), 'unmatched');
      assert.equal((await queue.findOutgoing(job, job.key))?.status, 'queued');
      const updated = await worker().receipt(shop, callback);
      assert.ok(updated && updated !== 'unmatched');
      assert.equal(updated.status, status);
      assert.equal(await worker().receipt(shop, callback), null);
      assert.equal(await worker().takeOutgoing(at(30_005)), null);
      assert.deepEqual(await worker().forTurn(shop.businessId, status), [{
        requestId: job._id, event: 'turn-created', mode: 'template', status, attempts: 1, at: at(10),
      }]);
    }
  });

  it('does not resend a timeout or an interrupted dispatch and reconciles both by callback ID', async () => {
    for (const code of ['meta-timeout', 'dispatch-interrupted']) {
      const job = await startSend({ ...dispatch, key: code });
      if (code === 'meta-timeout') await queue.finishOutgoing(job, { status: 'uncertain', code }, at(10_000));
      const restarted = worker();
      assert.equal(await restarted.takeOutgoing(at(60_000)), null);
      const stored = await restarted.findOutgoing(shop, code);
      assert.equal(stored?.status, 'uncertain');
      assert.equal(stored?.code, code);
      assert.equal(await restarted.takeOutgoing(at(86_400_000)), null);
      assert.deepEqual(await restarted.enqueue({ ...dispatch, key: code }, at()), { status: 'duplicate', requestId: job._id });
      const delivered = await restarted.receipt(shop, {
        ...receipt('delivered', 90_000), requestId: job._id, messageId: 'wamid.' + code,
      });
      assert.ok(delivered && delivered !== 'unmatched');
      assert.equal(delivered.status, 'delivered');
      assert.equal(delivered.code, undefined);
    }
  });

  it('retries explicit transient rejections at 30s and 60s only, never permanent errors', async () => {
    const transient = { status: 'failed', code: 'meta-130429', retryable: true } as const;
    let job = await startSend();
    let ms = 0;
    for (const delay of [30_000, 60_000]) {
      assert.equal((await queue.finishOutgoing(job, transient, at(ms)))?.status, 'queued');
      ms += delay;
      assert.equal(await worker().takeOutgoing(at(ms - 1)), null);
      const next = await worker().takeOutgoing(at(ms));
      assert.ok(next);
      assert.equal(next._id, job._id);
      assert.equal(next.attempts, job.attempts + 1);
      assert.equal(await queue.finishOutgoing(job, transient, at(ms)), null);
      job = next;
    }
    assert.equal((await queue.finishOutgoing(job, transient, at(ms)))?.status, 'failed');
    const permanent = await startSend({ ...dispatch, key: 'permanent' });
    const rejected = await queue.finishOutgoing(permanent, { ...transient, retryable: false }, at());
    assert.equal(rejected?.status, 'failed');
    assert.equal(await worker().takeOutgoing(at(86_400_000)), null);
  });

  it('applies or defers a delivery racing with acceptance when Meta omits the callback ID', async () => {
    const job = await startSend();
    const delivered = receipt('delivered', 1000);
    const [result] = await Promise.all([
      worker().receipt(shop, delivered),
      queue.finishOutgoing(job, { status: 'accepted', messageId }, at(1000)),
    ]);
    assert.ok(result);
    if (result === 'unmatched') await worker().receipt(shop, delivered);
    assert.equal((await queue.findOutgoing(shop, dispatch.key))?.status, 'delivered');
  });

  it('lets a callback beat acceptance and prevents late failures or receipts from regressing delivery', async () => {
    const job = await startSend();
    assert.equal(await queue.receipt(shop, receipt('sent')), 'unmatched');
    const sent = await worker().receipt(shop, { ...receipt('sent', 2000), requestId: job._id });
    assert.ok(sent && sent !== 'unmatched');
    assert.equal(sent.status, 'sent');
    assert.equal(await queue.finishOutgoing(job, { status: 'accepted', messageId }, at(3000)), null);
    assert.equal(await queue.receipt(shop, { ...receipt('read'), requestId: job._id, messageId: 'wamid.wrong' }), 'unmatched');
    assert.equal(await queue.receipt(shop, receipt('failed', 1000)), null);
    const failed = await queue.receipt(shop, { ...receipt('failed', 4000), code: '131047' });
    assert.ok(failed && failed !== 'unmatched');
    assert.equal(failed.status, 'failed');
    assert.equal(failed.code, 'meta-131047');
    assert.equal(await queue.receipt(shop, receipt('sent', 5000)), null);
    const delivered = await queue.receipt(shop, receipt('delivered', 6000));
    assert.ok(delivered && delivered !== 'unmatched');
    assert.equal(delivered.status, 'delivered');
    assert.equal(delivered.code, undefined);
    assert.equal(await queue.receipt(shop, receipt('failed', 7000)), null);
    await Promise.all([queue.receipt(shop, receipt('read', 8000)), worker().receipt(shop, receipt('failed', 9000))]);
    assert.equal(await queue.receipt(shop, receipt('delivered', 10_000)), null);
    assert.equal(await queue.receipt(shop, receipt('read', 11_000)), null);
    const final = await worker().findOutgoing(shop, dispatch.key);
    assert.equal(final?.status, 'read');
    assert.deepEqual(final?.statusAt, at(8000));
  });
});
