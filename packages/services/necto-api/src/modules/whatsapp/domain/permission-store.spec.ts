import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyPermission, assertPermissionReplay, type PermissionChange, PermissionConflict, permissionEvent,
  permissionScope, permissionsOf, type PermissionState,
} from './permission-store';

const at = (ms: number) => new Date(Date.UTC(2026, 11, 28) + ms);
const contact = { kind: 'phone', value: '+12025550123' } as const;
const grant: PermissionChange = {
  businessId: 'shop', recipient: contact, source: 'turnos-form', purpose: 'turnos',
  decision: 'granted', at: at(1), reference: 'ticket-1',
};
const order: PermissionChange = { ...grant, purpose: 'pedidos', source: 'pedidos-form', reference: 'order-1' };
const stop: PermissionChange = {
  ...grant, source: 'whatsapp', purpose: 'all', decision: 'revoked', at: at(2), reference: 'wamid.stop',
};
const revoke: PermissionChange = {
  ...grant, source: 'admin', decision: 'revoked', at: at(3), reference: 'admin-1',
};

function project(...changes: PermissionChange[]) {
  const state = changes.reduce<PermissionState | null>((prior, change) => applyPermission(prior, permissionEvent(change)), null);
  return permissionsOf(state);
}

describe('WhatsApp permission decisions', () => {
  it('starts unknown and records each purpose separately without changing previous state', () => {
    assert.deepEqual(project(), { blockedAt: null });
    const current = applyPermission(null, permissionEvent(grant));
    assert.deepEqual(permissionsOf(current), {
      blockedAt: null,
      turnos: { status: 'granted', source: 'turnos-form', at: grant.at, version: permissionEvent(grant).version },
    });
    const next = applyPermission(current, permissionEvent(order));
    assert.equal(next.pedidos?.status, 'granted');
    assert.equal(current.pedidos, undefined);
    assert.deepEqual(current.turnos, next.turnos);
  });

  it('confines form decisions to their own purpose and bars grants from non-form sources', () => {
    for (const changes of [
      { source: 'admin' }, { source: 'whatsapp' }, { source: 'unknown' }, { source: 'pedidos-form' },
      { purpose: 'pedidos' }, { purpose: 'all' }, { purpose: 'all', decision: 'revoked' },
      { purpose: 'turnos', source: 'pedidos-form', decision: 'revoked' }, { decision: 'unknown' },
      { reference: ' ' }, { at: new Date(NaN) }, { businessId: '' }, { recipient: { kind: 'phone', value: '123' } },
    ]) {
      assert.throws(() => permissionEvent({ ...grant, ...changes } as PermissionChange), { kind: 'invalid' });
    }
    assert.equal(project({ ...order, decision: 'revoked' }).pedidos?.status, 'revoked');
    assert.deepEqual(project({ ...stop, source: 'admin' }).blockedAt, stop.at);
  });

  it('binds evidence to each business, contact and source and snapshots the decision time', () => {
    const date = at(1);
    const first = permissionEvent({ ...grant, at: date });
    date.setTime(0);
    assert.deepEqual(first.at, grant.at);
    assert.match(first.scope, /^[a-f0-9]{64}$/);
    assert.match(first.version, /^[a-f0-9]{64}$/);
    assert.equal(first.scope, permissionScope('shop', contact));
    assert.notEqual(first.scope, permissionScope('other', contact));
    assert.notEqual(first.scope, permissionScope('shop', { kind: 'phone', value: '+12025550124' }));
    assert.notEqual(first.scope, permissionScope('shop', { kind: 'bsuid', value: 'CO.TestContact' }));
    assert.notEqual(first.version, permissionEvent({ ...order, reference: grant.reference }).version);
    assert.notEqual(first.version, permissionEvent({ ...grant, reference: 'ticket-2' }).version);
    assert.ok(!JSON.stringify(first).includes(contact.value));
    assert.ok(!JSON.stringify(first).includes(grant.reference));
  });

  it('recognizes retries at a later time but rejects a reused reference with a different decision or purpose', () => {
    const old = permissionEvent({ ...grant, decision: 'revoked' });
    const replay = permissionEvent({ ...grant, decision: 'revoked', at: at(9) });
    assert.equal(replay.version, old.version);
    assertPermissionReplay(old, replay);
    assert.throws(() => assertPermissionReplay(old, permissionEvent(grant)), PermissionConflict);
    assert.throws(() => assertPermissionReplay(permissionEvent(stop), permissionEvent({ ...stop, purpose: 'pedidos' })),
      { kind: 'conflict', code: 'whatsapp-permission-conflict' });
  });

  it('gives revocations precedence at equal times and resolves equal decisions independently of order', () => {
    const tied = { ...grant, at: revoke.at };
    assert.deepEqual(project(tied, revoke), project(revoke, tied));
    assert.equal(project(revoke, tied).turnos?.status, 'revoked');
    assert.equal(project(revoke, tied).blockedAt, null);
    const another = { ...grant, reference: 'ticket-2' };
    assert.deepEqual(project(grant, another), project(another, grant));
  });

  it('blocks both purposes after a global stop, even with late grants or newer individual revocations', () => {
    const blocked = project(grant, order, stop);
    assert.deepEqual(blocked.blockedAt, stop.at);
    assert.equal(blocked.turnos?.status, 'revoked');
    assert.equal(blocked.pedidos?.status, 'revoked');
    assert.deepEqual(project(stop, grant, order), blocked);
    assert.deepEqual(project(stop, { ...grant, at: stop.at }), blocked);
    assert.deepEqual(project(stop, revoke).blockedAt, stop.at);
    const latest = { ...stop, at: at(4), reference: 'wamid.stop-again' };
    assert.deepEqual(project(latest, stop).blockedAt, latest.at);
  });

  it('lifts a stop only for a later explicit grant and retains the stop when that grant is revoked', () => {
    const restored = { ...grant, at: at(3), reference: 'ticket-2' };
    const result = project(stop, restored);
    assert.deepEqual(project(restored, stop), result);
    assert.equal(result.blockedAt, null);
    assert.equal(result.turnos?.status, 'granted');
    assert.equal(result.pedidos?.status, 'revoked');
    const revoked = { ...revoke, at: at(4) };
    assert.deepEqual(project(stop, restored, revoked).blockedAt, stop.at);
    assert.equal(project(stop, restored, { ...order, at: at(3) }, revoked).blockedAt, null);
  });
});
