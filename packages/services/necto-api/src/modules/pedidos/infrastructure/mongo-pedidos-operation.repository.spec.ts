import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createConnection, type Connection, type Model } from 'mongoose';
import { PedidosIdempotencyConflictError } from '../domain/errors';
import type { OrderActor } from '../domain/order';
import {
  buildCustomerAddress,
  closeOrderDelivery,
  createOrder,
  transitionOrderStage,
  updateOrderLogistics,
} from '../domain/order-operations';
import { MongoPedidosAddressRepository } from './mongo-pedidos-address.repository';
import { MongoPedidosOrderRepository } from './mongo-pedidos-order.repository';
import { MongoPedidosPaymentJournalRepository } from './mongo-pedidos-payment-journal.repository';
import { PedidosAddressRecord, PedidosAddressSchema } from './pedidos-address.schema';
import {
  PedidosOrderCounterRecord,
  PedidosOrderCounterSchema,
  PedidosOrderRecord,
  PedidosOrderSchema,
} from './pedidos-order.schema';
import { PedidosPaymentJournalRecord, PedidosPaymentJournalSchema } from './pedidos-payment-journal.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;

const ADMIN: OrderActor = {
  name: 'Ana Admin',
  email: 'ana@example.test',
  role: 'admin',
  stages: ['confirmation', 'preparation', 'dispatch'],
  canCollectCash: true,
};

describe(
  'Mongo Pedidos operational repositories (real MongoDB)',
  { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' },
  () => {
    const businessA = `test-pedidos-op-a-${randomUUID()}`;
    const businessB = `test-pedidos-op-b-${randomUUID()}`;
    let connection: Connection;
    let orderModel: Model<PedidosOrderRecord>;
    let counterModel: Model<PedidosOrderCounterRecord>;
    let addressModel: Model<PedidosAddressRecord>;
    let journalModel: Model<PedidosPaymentJournalRecord>;
    let orders: MongoPedidosOrderRepository;
    let addresses: MongoPedidosAddressRepository;
    let journal: MongoPedidosPaymentJournalRepository;

    before(async () => {
      connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
      orderModel = connection.model<PedidosOrderRecord>(PedidosOrderRecord.name, PedidosOrderSchema);
      counterModel = connection.model<PedidosOrderCounterRecord>(
        PedidosOrderCounterRecord.name,
        PedidosOrderCounterSchema,
      );
      addressModel = connection.model<PedidosAddressRecord>(PedidosAddressRecord.name, PedidosAddressSchema);
      journalModel = connection.model<PedidosPaymentJournalRecord>(
        PedidosPaymentJournalRecord.name,
        PedidosPaymentJournalSchema,
      );

      orders = new MongoPedidosOrderRepository(orderModel, counterModel);
      addresses = new MongoPedidosAddressRepository(addressModel);
      journal = new MongoPedidosPaymentJournalRepository(journalModel, counterModel);

      await Promise.all([orders.onModuleInit(), addresses.onModuleInit(), journal.onModuleInit()]);
    });

    after(async () => {
      try {
        if (connection?.readyState === 1) {
          const filter = { businessId: { $in: [businessA, businessB] } };
          await Promise.all([
            orderModel.deleteMany(filter),
            counterModel.deleteMany(filter),
            addressModel.deleteMany(filter),
            journalModel.deleteMany(filter),
          ]);
        }
      } finally {
        await connection?.close();
      }
    });

    it('allocates sequential per-business codes, enforces optimistic lock, unsets cleared fields, and enforces idempotency', async () => {
      const now = new Date('2026-06-10T15:00:00.000Z');
      const code1 = await orders.nextOrderCode(businessA);
      const code2 = await orders.nextOrderCode(businessA);
      const codeB1 = await orders.nextOrderCode(businessB);
      assert.equal(code1, 'P-001');
      assert.equal(code2, 'P-002');
      assert.equal(codeB1, 'P-001');

      const draft = createOrder(
        {
          businessId: businessA,
          code: code1,
          configVersion: 1,
          currency: 'COP',
          actor: ADMIN,
          idempotencyKey: 'mongo-create-key-01',
          idempotencyFingerprint: 'fp-create-01',
        },
        {
          customerName: 'Laura Gomez',
          customerPhone: '+57 300 111 2233',
          items: [{ name: 'Latte', quantity: 2, unitPrice: 12000 }],
          shippingFee: 6000,
          modality: 'delivery',
          address: { street: 'Calle 10 # 20-30', city: 'Bogota' },
          carrier: 'servientrega',
          trackingNumber: 'TRK-100',
          paymentMethod: 'cod',
          confirmOnCreate: true,
        },
        now,
      );

      const saved = await orders.insert(draft);
      assert.equal(saved.code, 'P-001');
      assert.equal(saved.version, 1);

      // Same idempotencyKey + same fingerprint replays existing order
      const replayed = await orders.insert({ ...draft, id: randomUUID(), code: code2 });
      assert.equal(replayed.id, saved.id);

      // Same idempotencyKey + different fingerprint rejects with PedidosIdempotencyConflictError
      await assert.rejects(
        orders.insert({
          ...draft,
          id: randomUUID(),
          code: code2,
          idempotencyFingerprint: 'fp-different',
        }),
        PedidosIdempotencyConflictError,
      );

      // Cross-business isolation
      assert.equal(await orders.findById(businessB, saved.id), null);

      // Clear optional logistics field and verify MongoDB actually unsets it
      const cleared = updateOrderLogistics(saved, { trackingNumber: null }, ADMIN, new Date('2026-06-10T15:02:00.000Z'));
      const v2 = await orders.replace(cleared, 1);
      assert.ok(v2);
      assert.equal(v2.version, 2);
      assert.equal(v2.trackingNumber, undefined);

      // Stale version returns null
      assert.equal(await orders.replace(cleared, 1), null);

      // Advance to in_transit and close delivery into payment journal
      const prep = (await orders.replace(transitionOrderStage(v2, 'preparing', ADMIN, now), 2))!;
      const ready = (await orders.replace(transitionOrderStage(prep, 'ready', ADMIN, now), 3))!;
      const inTransit = (await orders.replace(transitionOrderStage(ready, 'in_transit', ADMIN, now), 4))!;

      const ref1 = await journal.nextReference(businessA);
      assert.equal(ref1, 'COB-0001');
      const { order: closedDraft, journalEntry } = closeOrderDelivery(
        inTransit,
        { receivedAmount: 40000 },
        ADMIN,
        ref1,
        new Date('2026-06-10T15:30:00.000Z'),
        { key: 'mongo-close-key-01', fingerprint: 'fp-close-01' },
      );

      const closed = await orders.replace(closedDraft, inTransit.version);
      assert.ok(closed);
      assert.equal(closed.stage, 'delivered');
      assert.equal(closed.paymentClosing?.authorizedBy, ADMIN.email);
      assert.equal(closed.paymentClosing?.cashCustodian, ADMIN.name);

      const savedJournal = await journal.insert(journalEntry);
      assert.equal(savedJournal.reference, 'COB-0001');
      assert.equal(savedJournal.authorizedBy, ADMIN.email);
      assert.equal(savedJournal.cashCustodian, ADMIN.name);

      const byOrder = await journal.findByOrderId(businessA, closed.id);
      assert.equal(byOrder.length, 1);
      assert.equal(byOrder[0].changeAmount, 10000);

      // Duplicate journal idempotency key with different fingerprint throws conflict
      const ref2 = await journal.nextReference(businessA);
      await assert.rejects(
        journal.insert({
          ...journalEntry,
          id: randomUUID(),
          reference: ref2,
          idempotencyFingerprint: 'fp-close-different',
        }),
        PedidosIdempotencyConflictError,
      );
    });

    it('upserts reusable customer addresses deduplicated by normalized phone and street', async () => {
      const now = new Date('2026-06-10T15:00:00.000Z');
      const first = await addresses.upsert(
        buildCustomerAddress(
          businessA,
          {
            phone: '+57 300 555-9999',
            customerName: 'Laura',
            address: { street: 'Calle 10  # 20-30', neighborhood: 'Centro' },
          },
          now,
        ),
      );
      const updated = await addresses.upsert(
        buildCustomerAddress(
          businessA,
          {
            phone: '+573005559999',
            customerName: 'Laura Gomez',
            address: { street: '  calle 10 # 20-30 ', neighborhood: 'Chapinero', city: 'Bogota' },
          },
          new Date('2026-06-10T16:00:00.000Z'),
        ),
      );

      assert.equal(updated.id, first.id);
      assert.equal(updated.customerName, 'Laura Gomez');
      assert.equal(updated.address.neighborhood, 'Chapinero');

      const found = await addresses.findByBusinessId(businessA, '573005559999');
      assert.equal(found.length, 1);
      assert.equal((await addresses.findByBusinessId(businessB, '573005559999')).length, 0);
    });
  },
);
