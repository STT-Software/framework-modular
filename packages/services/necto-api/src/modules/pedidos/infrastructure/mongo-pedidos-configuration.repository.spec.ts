import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createConnection, type Connection, type Model } from 'mongoose';
import { newPedidosConfiguration } from '../domain/configuration';
import { addOperator, completeConfiguration, updateModalities, updateOperator } from '../domain/operations';
import { MongoPedidosConfigurationRepository } from './mongo-pedidos-configuration.repository';
import { PedidosConfigurationRecord, PedidosConfigurationSchema } from './pedidos-configuration.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;

describe(
  'MongoPedidosConfigurationRepository (real MongoDB)',
  { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' },
  () => {
    const businessId = `test-pedidos-cfg-${randomUUID()}`;
    let connection: Connection;
    let model: Model<PedidosConfigurationRecord>;
    let repository: MongoPedidosConfigurationRepository;

    before(async () => {
      connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
      model = connection.model<PedidosConfigurationRecord>(
        PedidosConfigurationRecord.name,
        PedidosConfigurationSchema,
      );
      await model.init();
      repository = new MongoPedidosConfigurationRepository(model);
    });

    after(async () => {
      try {
        if (connection?.readyState === 1) await model.deleteMany({ businessId });
      } finally {
        await connection?.close();
      }
    });

    it('inserts idempotently, queries by operator email, and enforces optimistic version locking', async () => {
      const now = new Date('2026-06-10T15:00:00.000Z');
      const initial = newPedidosConfiguration(businessId, now, 'food');

      const inserted = await repository.insert(initial);
      assert.equal(inserted.businessId, businessId);
      assert.equal(inserted.version, 1);

      // Duplicate insert returns existing document without throwing
      const duplicate = await repository.insert({ ...initial, profile: 'fashion' });
      assert.equal(duplicate.profile, 'food');

      const opEmail = `op-${randomUUID()}@example.test`;
      const withOp = addOperator(
        inserted,
        {
          name: 'Operator One',
          email: opEmail,
          phone: null,
          stages: ['confirmation', 'dispatch'],
          canCollectCash: true,
        },
        new Date('2026-06-10T15:02:00.000Z'),
        randomUUID,
        'boss@example.test',
      );
      const completed = completeConfiguration(withOp, new Date('2026-06-10T15:04:00.000Z'));
      const editedDraft = updateModalities(completed, ['pickup'], 'counter', new Date('2026-06-10T15:05:00.000Z'));

      const updated = await repository.replace(1, editedDraft);
      assert.ok(updated);
      assert.equal(updated.version, 2);
      assert.equal(updated.readyAt, null);
      assert.deepEqual(updated.modalities, ['pickup']);
      assert.ok(updated.publishedSnapshot);
      assert.deepEqual(updated.publishedSnapshot.modalities, ['delivery', 'pickup', 'on_site']);
      assert.equal(updated.operators[0].canCollectCash, true);
      assert.equal(updated.operators[0].cashGrant?.grantedBy, 'boss@example.test');
      assert.equal(updated.operators[0].cashRevokedAt, null);

      // Revoke cash permission and verify persistence
      const revoked = updateOperator(
        updated,
        updated.operators[0].id,
        {
          name: 'Operator One',
          email: opEmail,
          phone: null,
          stages: ['confirmation', 'dispatch'],
          canCollectCash: false,
        },
        new Date('2026-06-10T15:06:00.000Z'),
        'boss@example.test',
      );
      const savedRevoked = await repository.replace(2, revoked);
      assert.ok(savedRevoked);
      assert.equal(savedRevoked.operators[0].canCollectCash, false);
      assert.equal(savedRevoked.operators[0].cashGrant, null);
      assert.ok(savedRevoked.operators[0].cashRevokedAt);

      // Stale version returns null
      const stale = await repository.replace(1, { ...savedRevoked, touched: false });
      assert.equal(stale, null);

      const byEmail = await repository.findByOperatorEmail(opEmail);
      assert.equal(byEmail.length, 1);
      assert.equal(byEmail[0].businessId, businessId);
      assert.ok(byEmail[0].publishedSnapshot);
    });

    it('hydrates legacy documents missing publishedSnapshot and operator cash fields cleanly', async () => {
      const legacyBiz = `test-pedidos-cfg-legacy-${randomUUID()}`;
      const now = new Date('2026-06-10T15:00:00.000Z');
      const base = newPedidosConfiguration(legacyBiz, now, 'food');
      try {
        await model.collection.insertOne({
          businessId: legacyBiz,
          profile: base.profile,
          seeded: true,
          touched: false,
          modalities: base.modalities,
          onSiteMode: base.onSiteMode,
          fulfillment: base.fulfillment,
          payments: base.payments,
          sla: base.sla,
          operators: [
            {
              id: randomUUID(),
              name: 'Legacy Op',
              email: `legacy-${randomUUID()}@example.test`,
              phone: null,
              stages: ['confirmation'],
              createdAt: now,
            },
          ],
          currentStep: null,
          visitedSteps: [],
          readyAt: null,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        const loaded = await repository.findByBusinessId(legacyBiz);
        assert.ok(loaded);
        assert.equal(loaded.publishedSnapshot, null);
        assert.equal(loaded.operators[0].canCollectCash, false);
        assert.equal(loaded.operators[0].cashGrant, null);
        assert.equal(loaded.operators[0].cashRevokedAt, null);
      } finally {
        await model.deleteMany({ businessId: legacyBiz });
      }
    });
  },
);
