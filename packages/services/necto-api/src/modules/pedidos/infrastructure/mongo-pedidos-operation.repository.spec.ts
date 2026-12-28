import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createConnection, type Connection, type Model } from 'mongoose';
import { BusinessAccessChecks } from '../../business-access/public';
import { PedidosOperationService } from '../application/pedidos-operation.service';
import { ScheduledOrdersWorker } from '../application/scheduled-orders.worker';
import { PedidosWrites } from '../application/pedidos-writes';
import { BOSS, aBusiness, setupPedidos } from '../fakes.spec';
import { MongoPedidosTransactions } from './mongo-pedidos-transactions';
import {
  InvalidPedidosDataError,
  PedidosIdempotencyConflictError,
  StalePedidosOrderError,
} from '../domain/errors';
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
          const filter = { businessId: { $in: [businessA, businessB, atomicBusiness, optionalKeyBusiness, incidentBusiness, scheduledBusiness] } };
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

    const atomicBusiness = `atomic-${randomUUID()}`;
    const optionalKeyBusiness = `optional-key-${randomUUID()}`;

    const scheduledBusiness = 'scheduled-' + randomUUID();

    it('activates a due order only once across two independent workers', async () => {
      const { directory, clock } = setupPedidos();
      const businessId = scheduledBusiness;
      directory.businesses.clear();
      directory.set(aBusiness({ id: businessId }));
      const now = clock.now();
      const scheduledFor = new Date(now.getTime() + 1000);
      const order = await orders.insert(createOrder(
        { businessId, code: 'P-001', configVersion: 1, currency: 'COP', actor: ADMIN },
        {
          customerName: 'Test Customer', customerPhone: '3101234567', modality: 'pickup',
          paymentMethod: 'cod', items: [{ name: 'Coffee', quantity: 1, unitPrice: 10000 }], scheduledFor,
        },
        now,
      ));
      const future = await orders.insert({
        ...order, id: randomUUID(), code: 'P-002', scheduledFor: new Date(scheduledFor.getTime() + 1),
      });
      clock.advance(1000);
      const workerA = new ScheduledOrdersWorker(orders, directory, new PedidosWrites(), clock);
      const workerB = new ScheduledOrdersWorker(orders, directory, new PedidosWrites(), clock);
      await Promise.all([workerA.tick(), workerB.tick()]);

      const saved = await orders.findById(businessId, order.id);
      assert.ok(saved);
      assert.equal(saved.scheduledFor, null);
      assert.equal(saved.stage, 'new');
      assert.equal(saved.version, order.version + 1);
      assert.equal(saved.statusHistory.length, order.statusHistory.length + 1);
      assert.equal(saved.statusHistory.at(-1)?.label, 'Scheduled order activated');
      assert.equal(saved.statusHistory.at(-1)?.operator, 'Sistema');
      assert.equal(saved.operatorTrail.length, order.operatorTrail.length + 1);
      assert.equal(saved.operatorTrail.at(-1)?.actorId, 'scheduler');
      assert.deepEqual(await orders.findById(businessId, future.id), future);
    });

    it('rechecks expiry, excludes alerts and cancels once across workers using the stored deadline', async () => {
      const { directory, clock } = setupPedidos();
      const businessId = scheduledBusiness;
      directory.set(aBusiness({ id: businessId }));
      const now = clock.now();
      const order = createOrder(
        { businessId, code: 'P-003', configVersion: 1, currency: 'COP', actor: ADMIN },
        { customerName: 'Test Buyer', customerPhone: '3101234567', modality: 'pickup',
          paymentMethod: 'cod', items: [{ name: 'Coffee', quantity: 1, unitPrice: 10000 }] }, now,
      );
      const workflow = { mode: 'manual', requireTransferReceipt: false, highFreight: false, confirmationMinutes: 1,
        preparationMinutes: 15, urgencyThresholdMinutes: 10, expiryAction: 'auto_cancel', dueAt: new Date(now.getTime() + 60000) } as const;
      const pending = await orders.insert({ ...order, workflow });
      const alert = await orders.insert({ ...order, code: 'P-004', id: randomUUID(), workflow: { ...workflow, expiryAction: 'alert_only' } });
      const workers = [1, 2].map(() => new ScheduledOrdersWorker(orders, directory, new PedidosWrites(), clock));
      clock.advance(60_000);
      await Promise.all(workers.map(worker => worker.tick()));
      const saved = await orders.findById(businessId, pending.id);
      assert.equal(saved?.stage, 'cancelled');
      assert.equal(saved?.version, 2);
      assert.equal(saved?.cancellation?.cancelledBy, 'Sistema');
      assert.equal((await orders.findById(businessId, alert.id))?.stage, 'new');
    });

    const incidentBusiness = 'incident-' + randomUUID();

    it('persists delivery failures, opens once and resolves atomically against the order version', async () => {
      const base = setupPedidos();
      const businessId = incidentBusiness;
      base.directory.set(aBusiness({ id: businessId }));
      await base.service.complete(BOSS, businessId);
      const access: BusinessAccessChecks = {
        async requireSession() {},
        async requireAdministrator() {},
        async requireOperator() {},
      };
      const service = new PedidosOperationService(
        access,
        base.directory,
        base.store,
        orders,
        addresses,
        journal,
        base.clock,
        new PedidosWrites(),
        new MongoPedidosTransactions(connection),
        base.boardLayouts,
        base.profiles,
        base.scheduleReader,
      );
      const caller = { email: BOSS, businessId, role: 'admin' as const };
      const order = await service.createOrder(caller, {
        customerName: 'Ana Perez', customerPhone: '3101234567', modality: 'delivery', confirmOnCreate: true,
        address: { street: 'Street 1', city: 'Cali' }, paymentMethod: 'cod',
        items: [{ name: 'Coffee', quantity: 2, unitPrice: 12000 }],
      });
      await service.transitionOrder(caller, order.id, { toStage: 'preparing', expectedVersion: 1 });
      await service.transitionOrder(caller, order.id, { toStage: 'ready', expectedVersion: 2 });
      const failed = await service.recordDeliveryFailure(caller, order.id, {
        expectedVersion: 3, motive: 'wrong_address', outcome: 'retry',
      });
      const id = failed.deliveryAttempts[0].id;
      const filter = { businessId, id: order.id };
      assert.equal((await orderModel.findOne(filter).lean())?.deliveryAttempts[0].status, 'pending');
      await orderModel.updateOne(filter, { $unset: { 'deliveryAttempts.0.status': 1 } });
      const [pending] = await service.listIncidents(caller);
      assert.equal(pending.status, 'pending');
      assert.equal(pending.orderVersion, 4);
      const opened = await service.openIncident(caller, id, { expectedVersion: 4 });
      assert.equal(opened.incident.status, 'open');
      assert.ok(opened.incident.openedAt);
      assert.equal((await service.openIncident(caller, id, { expectedVersion: 5 })).order.version, 5);
      const input = { resolution: 'new_address' as const, recipientName: 'Ana', notes: 'Check the door', newAddress: 'Street 2' };
      await assert.rejects(service.resolveIncident(caller, id, { ...input, expectedVersion: 4 }), StalePedidosOrderError);
      await service.resolveIncident(caller, id, { ...input, expectedVersion: 5 });
      assert.equal(await orders.replace(failed, 5), null);
      const saved = await orderModel.findOne(filter).lean();
      assert.equal(saved?.address?.street, input.newAddress);
      assert.equal(saved?.version, 6);
      assert.match(saved!.operatorTrail.at(-1)!.action, /Resolved delivery incident/);
      const resolved = await service.getIncident(caller, id);
      assert.equal(resolved.address, 'Street 1');
      assert.equal(resolved.resolutionNotes, input.notes);
      assert.equal(resolved.resolvedBy, BOSS);
      assert.equal(resolved.status, 'resolved');
      assert.ok(resolved.resolvedAt);
      await service.recordDeliveryFailure(caller, order.id, { expectedVersion: 6, motive: 'rejected', outcome: 'cancel' });
      await orderModel.updateOne(filter, { $unset: { 'deliveryAttempts.1.status': 1 } });
      assert.ok((await service.listIncidents(caller)).every(item => item.status === 'resolved'));
    });

    it('records payment, reversal, and delivery closing without Idempotency-Key and keeps validation/replay intact', async () => {
      const base = setupPedidos();
      const businessId = optionalKeyBusiness;
      base.directory.set(aBusiness({ id: businessId }));
      await base.service.complete(BOSS, businessId);
      const access: BusinessAccessChecks = {
        async requireSession() {},
        async requireAdministrator() {},
        async requireOperator() {},
      };
      const service = new PedidosOperationService(
        access,
        base.directory,
        base.store,
        orders,
        addresses,
        journal,
        base.clock,
        new PedidosWrites(),
        new MongoPedidosTransactions(connection),
        base.boardLayouts,
        base.profiles,
        base.scheduleReader,
      );
      const caller = { email: BOSS, businessId, role: 'admin' as const };
      const input = {
        customerName: 'Camila Rojas',
        customerPhone: '+573112223344',
        modality: 'pickup' as const,
        items: [{ name: 'Capuccino', quantity: 1, unitPrice: 12000 }],
        paymentMethod: 'cod' as const,
      };

      // Paid creation without Idempotency-Key creates order + 1 journal entry
      const paidOnCreate = await service.createOrder(caller, { ...input, paid: true, paidWith: 15000 });
      assert.equal(paidOnCreate.paid, true);
      assert.equal((await journal.findByOrderId(businessId, paidOnCreate.id)).length, 1);

      // Charge & reversal without Idempotency-Key (and with blank whitespace header)
      const order = await service.createOrder(caller, { ...input, paid: false });
      const charged = await service.recordPayment(caller, order.id, {
        expectedVersion: order.version,
        paid: true,
        receivedAmount: 12000,
      });
      assert.equal(charged.order.paid, true);
      assert.ok(charged.journalEntry);
      assert.equal(charged.journalEntry.idempotencyFingerprint, '');
      assert.equal((await journal.findByOrderId(businessId, order.id)).length, 1);

      // Stale version still fails cleanly without creating duplicate journal entries
      await assert.rejects(
        service.recordPayment(caller, order.id, {
          expectedVersion: order.version,
          paid: true,
          receivedAmount: 12000,
        }),
        StalePedidosOrderError,
      );
      assert.equal((await journal.findByOrderId(businessId, order.id)).length, 1);

      const reversed = await service.recordPayment(
        caller,
        order.id,
        { expectedVersion: charged.order.version, paid: false, note: 'Wrong order' },
        '   ',
      );
      assert.equal(reversed.order.paid, false);
      assert.ok(reversed.journalEntry);
      assert.equal(reversed.journalEntry.direction, 'out');
      assert.equal(reversed.journalEntry.idempotencyFingerprint, '');
      assert.equal((await journal.findByOrderId(businessId, order.id)).length, 2);

      // Close delivery without Idempotency-Key transitions to delivered + 1 journal entry
      let readyOrder = reversed.order;
      for (const toStage of ['confirmed', 'preparing', 'ready'] as const) {
        readyOrder = await service.transitionOrder(caller, readyOrder.id, {
          expectedVersion: readyOrder.version,
          toStage,
        });
      }

      // Malformed Idempotency-Key still returns validation error (HTTP 400)
      await assert.rejects(
        service.closeDelivery(caller, readyOrder.id, { expectedVersion: readyOrder.version, receivedAmount: 12000 }, 'bad'),
        InvalidPedidosDataError,
      );

      await assert.rejects(service.transitionOrder(caller, readyOrder.id, {
        expectedVersion: readyOrder.version, toStage: 'delivered',
      }), /delivery closing/);
      assert.deepEqual((await service.getOrder(caller, readyOrder.id)).order, readyOrder);
      assert.equal((await journal.findByOrderId(businessId, order.id)).length, 2);

      const closed = await service.closeDelivery(caller, readyOrder.id, {
        expectedVersion: readyOrder.version,
        receivedAmount: 15000,
      });
      assert.equal(closed.order.stage, 'delivered');
      assert.equal(closed.order.paid, true);
      assert.equal(closed.order.paymentClosing?.changeAmount, 3000);
      assert.equal(closed.order.paymentClosing?.idempotencyKey, undefined);
      assert.equal(closed.journalEntry?.idempotencyFingerprint, '');
      assert.equal((await journal.findByOrderId(businessId, order.id)).length, 3);

      // Close delivery WITH Idempotency-Key still replays idempotently and detects payload conflicts
      let second = await service.createOrder(caller, { ...input, paid: false });
      for (const toStage of ['confirmed', 'preparing', 'ready'] as const) {
        second = await service.transitionOrder(caller, second.id, { expectedVersion: second.version, toStage });
      }
      const key = 'mongo-close-optional-01';
      const firstClose = await service.closeDelivery(
        caller,
        second.id,
        { expectedVersion: second.version, receivedAmount: 12000 },
        key,
      );
      const replayedClose = await service.closeDelivery(
        caller,
        second.id,
        { expectedVersion: second.version, receivedAmount: 12000 },
        key,
      );
      assert.deepEqual(replayedClose, firstClose);
      assert.equal((await journal.findByOrderId(businessId, second.id)).length, 1);

      await assert.rejects(
        service.closeDelivery(
          caller,
          second.id,
          { expectedVersion: second.version, receivedAmount: 20000 },
          key,
        ),
        PedidosIdempotencyConflictError,
      );
    });
    for (const action of ['paid-create', 'charge', 'reverse', 'refund', 'deliver'] as const) {
      it(`aborts both MongoDB writes for ${action}, even after journal insertion`, async () => {
        const base = setupPedidos();
        const businessId = atomicBusiness;
        base.directory.set(aBusiness({ id: businessId }));
        await base.service.complete(BOSS, businessId);
        const access: BusinessAccessChecks = {
          async requireSession() {}, async requireAdministrator() {}, async requireOperator() {},
        };
        const service = new PedidosOperationService(
          access, base.directory, base.store, orders, addresses, journal, base.clock, new PedidosWrites(),
          new MongoPedidosTransactions(connection), base.boardLayouts, base.profiles, base.scheduleReader,
        );
        const caller = { email: BOSS, businessId, role: 'admin' as const };
        const input = {
          customerName: 'Test Buyer', customerPhone: '+573112223344', modality: 'pickup',
          items: [{ name: 'Latte', quantity: 1, unitPrice: 10000 }], paymentMethod: 'cod',
        };
        let execute: () => Promise<unknown>;
        const key = 'mongo-atomic-' + action;
        if (action === 'paid-create') {
          execute = () => service.createOrder(caller, { ...input, paid: true, paidWith: 10000 }, key);
        } else {
          let order = await service.createOrder(caller, { ...input, paid: action === 'reverse' || action === 'refund' });
          if (action === 'refund') {
            order = await service.cancelOrder(caller, order.id, { expectedVersion: order.version, cause: 'customer_request' });
          }
          if (action === 'deliver') {
            for (const toStage of ['confirmed', 'preparing', 'ready'] as const) {
              order = await service.transitionOrder(caller, order.id, { expectedVersion: order.version, toStage });
            }
          }
          const command = { expectedVersion: order.version, receivedAmount: 10000 };
          execute = () => action === 'deliver'
            ? service.closeDelivery(caller, order.id, command, key)
            : service.recordPayment(caller, order.id, action === 'charge'
              ? { ...command, paid: true }
              : { expectedVersion: order.version, paid: false, refund: action === 'refund', note: 'Wrong order' }, key);
        }
        const state = async () => ({
          orders: await orderModel.find({ businessId }).sort({ id: 1 }).lean(),
          journal: await journalModel.find({ businessId }).sort({ id: 1 }).lean(),
          counters: await counterModel.find({ businessId }).sort({ kind: 1 }).lean(),
        });
        const before = await state();
        const insert = journal.insert.bind(journal);
        journal.insert = async entry => {
          await insert(entry);
          throw new Error('Injected journal failure');
        };
        try {
          await assert.rejects(execute(), /Injected journal failure/);
        } finally {
          journal.insert = insert;
        }
        assert.deepEqual(await state(), before);
        const saved = await execute();
        assert.deepEqual(await execute(), saved);
        assert.equal((await state()).journal.length, before.journal.length + 1);
      });
    }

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
