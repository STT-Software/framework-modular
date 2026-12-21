import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { mongo } from 'mongoose';
import { migrateQueueIndex } from './turnos-queue-index';

const uri = process.env.NECTO_TEST_MONGODB_URI;
it('replaces only the old operator constraint, preserves tickets and can be applied twice', { skip: !uri }, async () => {
  const client = new mongo.MongoClient(uri!);
  try {
    const tickets = await client.db().createCollection(`test_turnos_index_${randomUUID()}`);
    try {
      const legacy = { businessId: 1, 'attendedBy.operatorId': 1 } as const;
      const options = { unique: true, partialFilterExpression: { status: 'attending' } };
      const oldName = await tickets.createIndex(legacy, options);
      const otherName = await tickets.createIndex({ createdAt: 1 });
      const first = { businessId: 'shop', queueId: 'one', attendedBy: { operatorId: 'ana' }, status: 'attending' };
      const second = { ...first, queueId: 'two' };
      await tickets.insertOne({ ...first });
      await migrateQueueIndex(tickets, false);
      await assert.rejects(tickets.insertOne({ ...second }), { code: 11000 });
      await migrateQueueIndex(tickets, true);
      await migrateQueueIndex(tickets, true);
      assert.equal(await tickets.indexExists(oldName), false);
      assert.equal(await tickets.indexExists(otherName), true);
      assert.deepEqual(await tickets.findOne({}, { projection: { _id: 0 } }), first);
      await tickets.insertOne({ ...second });
      await assert.rejects(tickets.insertOne({ ...first }), { code: 11000 });
      await tickets.insertOne({ ...first, status: 'completed' });
    } finally {
      await tickets.drop();
    }
  } finally {
    await client.close();
  }
});
