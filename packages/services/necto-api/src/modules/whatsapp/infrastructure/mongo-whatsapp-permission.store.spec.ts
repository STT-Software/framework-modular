import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createConnection, type Connection } from 'mongoose';
import { inMongoTransaction } from '../../../platform/database/mongo-transaction';
import { type PermissionChange, PermissionConflict } from '../domain/permission-store';
import {
  MongoWhatsAppPermissionStore, PERMISSION_EVENTS, PERMISSIONS, PermissionEventSchema, PermissionSchema,
} from './mongo-whatsapp-permission.store';

const uri = process.env.NECTO_TEST_MONGODB_URI;
type Models = ConstructorParameters<typeof MongoWhatsAppPermissionStore>;
const at = (ms: number) => new Date(Date.UTC(2026, 11, 28) + ms);
const recipient = { kind: 'phone', value: '+12025550123' } as const;
const grant: PermissionChange = {
  businessId: 'shop', recipient, at: at(1), decision: 'granted', purpose: 'pedidos', source: 'pedidos-form', reference: 'order-1',
};
const stop: PermissionChange = {
  ...grant, at: at(2), decision: 'revoked', purpose: 'all', source: 'whatsapp', reference: 'wamid.stop',
};

describe('MongoWhatsAppPermissionStore (real MongoDB)', { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  const run = randomUUID();
  const permissionsName = 'test_whatsapp_permissions_' + run;
  const eventsName = 'test_whatsapp_permission_events_' + run;
  let db: Connection;
  const permissions = () => db.model<unknown, Models[0]>(PERMISSIONS);
  const events = () => db.model<unknown, Models[1]>(PERMISSION_EVENTS);
  const store = () => new MongoWhatsAppPermissionStore(permissions(), events());

  before(async () => {
    db = await createConnection(uri!, { serverSelectionTimeoutMS: 5000 }).asPromise();
    db.model(PERMISSIONS, PermissionSchema, permissionsName);
    db.model(PERMISSION_EVENTS, PermissionEventSchema, eventsName);
    await store().onModuleInit();
  });

  beforeEach(async () => {
    await Promise.all([db.collection(permissionsName).deleteMany({}), db.collection(eventsName).deleteMany({})]);
  });

  after(async () => {
    if (!db) return;
    try {
      await Promise.all([db.collection(permissionsName).drop(), db.collection(eventsName).drop()]);
    } finally {
      await db.close();
    }
  });

  it('deduplicates concurrent decisions and never renews an old grant on replay after restart', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => store().record(grant)));
    for (const result of results) assert.deepEqual(result, results[0]);
    assert.equal(await events().countDocuments(), 1);
    assert.equal(await permissions().countDocuments(), 1);
    const blocked = await store().record(stop);
    assert.deepEqual(blocked.blockedAt, stop.at);
    assert.deepEqual(await store().record({ ...grant, at: at(3) }), blocked);
    assert.deepEqual(await store().find(grant.businessId, recipient), blocked);
    assert.equal(await events().countDocuments(), 2);
  });

  it('rejects a grant reusing a revoked reference and a change of purpose under the same reference', async () => {
    const denied = await store().record({ ...grant, decision: 'revoked' });
    await assert.rejects(store().record({ ...grant, at: at(2) }), PermissionConflict);
    assert.deepEqual(await store().find(grant.businessId, recipient), denied);
    const blocked = await store().record(stop);
    await assert.rejects(store().record({ ...stop, purpose: 'turnos' }), PermissionConflict);
    assert.deepEqual(await store().find(grant.businessId, recipient), blocked);
    assert.equal(await events().countDocuments(), 2);
  });

  it('serializes competing first writes and keeps late decisions in the audit log', async () => {
    const newer: PermissionChange = { ...grant, at: at(3), purpose: 'turnos', source: 'turnos-form' };
    await Promise.all([
      store().record({ ...grant, at: stop.at }), store().record(stop), store().record(newer),
    ]);
    const state = await store().find(grant.businessId, recipient);
    assert.equal(state.blockedAt, null);
    assert.equal(state.turnos?.status, 'granted');
    assert.deepEqual(state.turnos?.at, newer.at);
    assert.equal(state.pedidos?.status, 'revoked');
    assert.deepEqual(state.pedidos?.at, stop.at);
    assert.deepEqual(await store().record({ ...grant, reference: 'late' }), state);
    const log = await events().find().lean();
    assert.equal(log.length, 4);
    assert.ok(log.every(row => row.recordedAt instanceof Date));
    assert.ok(log.some(row => row._id === state.turnos?.version && row.source === 'turnos-form'));
    assert.ok(log.some(row => row._id === state.pedidos?.version && row.source === 'whatsapp'));
  });

  it('isolates contacts and businesses without persisting contact values or raw source references', async () => {
    const bsuid = { kind: 'bsuid', value: 'CO.TestContact' } as const;
    const phoneState = await store().record(grant);
    assert.deepEqual(await store().find('other', recipient), { blockedAt: null });
    assert.deepEqual(await store().find('shop', bsuid), { blockedAt: null });
    await store().record({ ...grant, businessId: 'other', decision: 'revoked' });
    await store().record({ ...grant, recipient: bsuid, decision: 'revoked' });
    assert.deepEqual(await store().find('shop', recipient), phoneState);
    const rows = await db.collection(permissionsName).find().toArray();
    const log = await db.collection(eventsName).find().toArray();
    assert.equal(rows.length, 3);
    assert.equal(log.length, 3);
    assert.equal(rows.filter(row => row.businessId === 'shop').length, 2);
    assert.equal(log.filter(row => row.businessId === 'other').length, 1);
    const stored = JSON.stringify({ rows, log });
    for (const value of [recipient.value.slice(1), bsuid.value, grant.reference]) assert.ok(!stored.includes(value));
  });

  it('rolls back the audit insert when saving the snapshot fails and accepts the next retry', async t => {
    t.mock.method(permissions(), 'replaceOne', () => { throw new Error('Snapshot write failed'); }, { times: 1 });
    await assert.rejects(store().record(grant), /Snapshot write failed/);
    assert.equal(await events().countDocuments(), 0);
    assert.deepEqual(await store().find('shop', recipient), { blockedAt: null });
    assert.equal((await store().record(grant)).pedidos?.status, 'granted');
    assert.equal(await events().countDocuments(), 1);
  });

  it('rolls back the decision and audit when the originating module aborts its transaction', async () => {
    await assert.rejects(inMongoTransaction(db, async session => {
      await store().record(grant);
      assert.equal(await events().countDocuments().session(session), 1);
      throw new Error('Operation aborted');
    }), /Operation aborted/);
    assert.equal(await events().countDocuments(), 0);
    assert.equal(await permissions().countDocuments(), 0);
  });
});
