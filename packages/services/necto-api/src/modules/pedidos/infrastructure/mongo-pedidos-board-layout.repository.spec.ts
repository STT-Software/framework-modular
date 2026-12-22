import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { createConnection } from 'mongoose';
import { DEFAULT_BOARD_STAGE_IDS } from '../domain/board-layout';
import { ConcurrentPedidosChangeError } from '../domain/errors';
import {
  BOARD_LAYOUT_MODEL, BoardLayoutSchema, MongoPedidosBoardLayoutRepository, type StoredBoardLayout,
} from './mongo-pedidos-board-layout.repository';

const uri = process.env.NECTO_TEST_MONGODB_URI;

it('isolates board layouts and rejects lost updates and competing first inserts in MongoDB', { skip: !uri }, async () => {
  const connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
  const model = connection.model<StoredBoardLayout>(BOARD_LAYOUT_MODEL, BoardLayoutSchema);
  const repo = new MongoPedidosBoardLayoutRepository(model);
  const businessId = randomUUID();
  const other = randomUUID();
  const actor = 'admin@example.test';
  const now = new Date();
  const columns = DEFAULT_BOARD_STAGE_IDS.map(id => ({ id, label: id, color: '#112233', isDefault: true }));
  try {
    await repo.onModuleInit();
    assert.equal(await repo.get(businessId), null);
    assert.deepEqual(await repo.save(businessId, 0, columns, actor, now), { version: 1, columns });
    await assert.rejects(repo.save(businessId, 0, columns, actor, now), ConcurrentPedidosChangeError);
    assert.equal(await repo.get(other), null);
    const next = [{ id: 'col_test', label: 'Test', color: '#abcdef', isDefault: false }, ...columns];
    const updated = await repo.save(businessId, 1, next, actor, now);
    assert.deepEqual(updated, { version: 2, columns: next });
    await assert.rejects(repo.save(businessId, 1, columns, actor, now), ConcurrentPedidosChangeError);
    const race = await Promise.allSettled([0, 1].map(() => repo.save(other, 0, columns, actor, now)));
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
    assert.ok(race.some(r => r.status === 'rejected' && r.reason instanceof ConcurrentPedidosChangeError));
    assert.deepEqual(await repo.get(other), { version: 1, columns });
    assert.deepEqual(await repo.get(businessId), updated);
    const stored = await model.findOne({ businessId }).orFail().lean();
    assert.equal(stored.updatedBy, actor);
    assert.deepEqual(stored.updatedAt, now);
  } finally {
    try {
      if (connection.readyState === 1) await model.deleteMany({ businessId: { $in: [businessId, other] } });
    } finally {
      await connection.close();
    }
  }
});
