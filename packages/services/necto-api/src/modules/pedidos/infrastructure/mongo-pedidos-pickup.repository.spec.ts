import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { createConnection } from 'mongoose';
import { PedidosIdempotencyConflictError } from '../domain/errors';
import { transitionPickupStatus, type Pickup, type RecurringPickup } from '../domain/pickup';
import { pickupInput, scheduleInput } from '../fakes.spec';
import { MongoPedidosPickupRepository } from './mongo-pedidos-pickup.repository';
import { PedidosOrderCounterRecord, PedidosOrderCounterSchema } from './pedidos-order.schema';
import { PICKUP_MODEL, SCHEDULE_MODEL, PickupSchema, PickupScheduleSchema, type StoredPickup } from './pedidos-pickup.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;

it('persists pickups and schedules in MongoDB with atomic, business-scoped counters and keys', { skip: !uri }, async () => {
  const connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
  const pickups = connection.model<StoredPickup>(PICKUP_MODEL, PickupSchema);
  const schedules = connection.model<RecurringPickup>(SCHEDULE_MODEL, PickupScheduleSchema);
  const counters = connection.model<PedidosOrderCounterRecord>(PedidosOrderCounterRecord.name, PedidosOrderCounterSchema);
  const repo = new MongoPedidosPickupRepository(pickups, schedules, counters);
  const businessId = randomUUID();
  const other = randomUUID();
  try {
    await repo.onModuleInit();
    const codes = await Promise.all(Array.from({ length: 8 }, () => repo.nextCode(businessId)));
    assert.deepEqual(codes.sort(), ['REC-001', 'REC-002', 'REC-003', 'REC-004', 'REC-005', 'REC-006', 'REC-007', 'REC-008']);
    assert.equal(await repo.nextCode(other), 'REC-001');
    const common = { businessId, createdAt: new Date(), updatedAt: new Date() };
    const pickup: Pickup = {
      ...pickupInput, ...common, id: randomUUID(), code: 'REC-001', status: 'scheduled', createdBy: 'test@example.test',
    };
    const request = { key: randomUUID(), fingerprint: 'test' };
    await repo.insert(pickup, request);
    assert.deepEqual(await repo.replay(businessId, request), pickup);
    assert.equal(await repo.replay(other, request), null);
    await assert.rejects(repo.replay(businessId, { ...request, fingerprint: 'other' }), PedidosIdempotencyConflictError);
    await assert.rejects(repo.insert({ ...pickup, id: randomUUID() }), { code: 11000 });
    const schedule = await repo.insertSchedule({
      ...scheduleInput, ...common, id: randomUUID(), enabled: true, updatedBy: pickup.createdBy,
    });
    const update = { enabled: false, updatedAt: new Date(), updatedBy: 'operator@example.test' };
    assert.equal(await repo.updateSchedule(other, schedule.id, update), null);
    await repo.updateSchedule(businessId, schedule.id, update);
    assert.deepEqual(await repo.list(other), { pickups: [], schedules: [] });
    assert.deepEqual(await repo.list(businessId), { pickups: [pickup], schedules: [{ ...schedule, ...update }] });

    assert.equal(await repo.findById(other, pickup.id), null);
    const assigned = transitionPickupStatus(pickup, 'assigned', update.updatedBy, new Date());
    assert.equal(await repo.updateStatus({ ...pickup, businessId: other }, assigned), null);
    assert.deepEqual(await repo.updateStatus(pickup, assigned), assigned);
    const incident = transitionPickupStatus(assigned, 'incident', update.updatedBy, new Date(), '  Delayed  ');
    assert.deepEqual(await repo.updateStatus(assigned, incident), incident);
    assert.equal((await repo.findById(businessId, pickup.id))?.statusNote, 'Delayed');
    const closed = transitionPickupStatus(incident, 'completed', pickup.createdBy, new Date());
    assert.deepEqual(await repo.updateStatus(incident, closed), closed);
    assert.equal(await repo.updateStatus(assigned, incident), null);
    assert.deepEqual((await repo.list(businessId)).pickups, [closed]);
    assert.deepEqual(await repo.replay(businessId, request), closed);
    assert.deepEqual(await repo.list(other), { pickups: [], schedules: [] });
  } finally {
    try {
      if (connection.readyState === 1) {
        const filter = { businessId: { $in: [businessId, other] } };
        await Promise.all([pickups.deleteMany(filter), schedules.deleteMany(filter), counters.deleteMany(filter)]);
      }
    } finally {
      await connection.close();
    }
  }
});
