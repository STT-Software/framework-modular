import { PipelineAppointmentsService } from './pipeline-appointments.service';
import type { AppointmentLink } from '../domain/pipeline-appointments';
import { PIPELINE_STAGES } from '../domain/opportunity-types';
import type { PipelineLayout } from '../domain/pipeline';
import type { ChannelConfigState, Conversation } from '../domain/conversation';
import { DEFAULT_CHANNEL_CONFIG } from '../domain/conversation-config';
import { formatOrderNotificationMessage, generateLocalBotReply } from '../domain/conversation-replies';
import type { PedidosConversationRepository } from '../domain/pedidos-conversation.repository';
import { PedidosConversationsService } from './pedidos-conversations.service';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { BusinessAccessChecks } from '../../business-access/public';
import {
  ConversationNotFoundError,
  InvalidOrderTransitionError,
  InvalidPedidosDataError,
  ConcurrentPedidosChangeError,
  PedidosIdempotencyConflictError,
  PedidosIncompleteError,
  PedidosBusinessNotFoundError,
  PedidosNotEnabledError,
  InvalidPickupTransitionError,
  PickupNotFoundError,
  PickupScheduleNotFoundError,
  PedidosOperationForbiddenError,
  PedidosOrderNotFoundError,
  PedidosOutOfHoursError,
  StalePedidosOrderError,
} from '../domain/errors';
import type {
  PedidosCustomerAddress,
  PedidosOrder,
  PedidosPaymentJournalEntry,
} from '../domain/order';
import { PedidosAddressRepository } from '../domain/pedidos-address.repository';
import { ScheduledOrdersWorker } from './scheduled-orders.worker';
import { PedidosOrderRepository, SCHEDULED_BATCH_SIZE, type ExpiringOrderRef, type ScheduledOrderRef } from '../domain/pedidos-order.repository';
import { PedidosPaymentJournalRepository } from '../domain/pedidos-payment-journal.repository';
import type { Pickup, RecurringPickup } from '../domain/pickup';
import type { PedidosPickupRepository } from '../domain/pedidos-pickup.repository';
import { PedidosPickupsService } from './pedidos-pickups.service';
import { aBusiness, pickupInput, scheduleInput, BOSS, BUSINESS_ID, OTHER_BOSS, OTHER_BUSINESS_ID, setupPedidos } from '../fakes.spec';
import { PedidosOperationService, type CreateOrderCommand } from './pedidos-operation.service';
import { StorefrontService } from './storefront.service';
import type { StorefrontOrder } from '../domain/storefront';
import { newPedidosConfiguration } from '../domain/configuration';
import { completeConfiguration, ensureSeeded } from '../domain/operations';
import { PedidosWrites } from './pedidos-writes';

class FakeBusinessAccessChecks extends BusinessAccessChecks {
  readonly revokedOperators = new Set<string>();

  async requireSession(): Promise<void> {}

  async requireAdministrator(email: string, businessId: string): Promise<void> {
    if (businessId === BUSINESS_ID && email === BOSS) return;
    if (businessId === OTHER_BUSINESS_ID && email === OTHER_BOSS) return;
    throw new PedidosOperationForbiddenError('Not administrator of this business');
  }

  async requireOperator(email: string, businessId: string): Promise<void> {
    if (this.revokedOperators.has(`${businessId}:${email}`)) {
      throw new PedidosOperationForbiddenError('Operator access revoked');
    }
  }
}

class InMemoryPedidosOrderRepository extends PedidosOrderRepository {
  readonly items = new Map<string, PedidosOrder>();
  readonly counters = new Map<string, number>();

  async nextOrderCode(businessId: string): Promise<string> {
    const seq = (this.counters.get(businessId) ?? 0) + 1;
    this.counters.set(businessId, seq);
    return `P-${String(seq).padStart(3, '0')}`;
  }

  async findByBusinessId(businessId: string): Promise<PedidosOrder[]> {
    return [...this.items.values()]
      .filter((order) => order.businessId === businessId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((order) => structuredClone(order));
  }

  async findDueScheduled(now: Date, limit = SCHEDULED_BATCH_SIZE, after?: ScheduledOrderRef) {
    const compare = (a: ScheduledOrderRef, b: ScheduledOrderRef) =>
      a.scheduledFor.getTime() - b.scheduledFor.getTime() || a.id.localeCompare(b.id);
    return [...this.items.values()]
      .flatMap(({ businessId, id, scheduledFor, stage }) =>
        scheduledFor && scheduledFor <= now && !['delivered', 'cancelled', 'in_transit'].includes(stage)
          ? [{ businessId, id, scheduledFor }] : [])
      .filter(order => !after || compare(order, after) > 0)
      .sort(compare)
      .slice(0, Math.max(0, limit));
  }

  async findExpiredConfirmations(now: Date, limit: number, after?: ExpiringOrderRef) {
    const compare = (a: ExpiringOrderRef, b: ExpiringOrderRef) =>
      a.dueAt.getTime() - b.dueAt.getTime() || a.id.localeCompare(b.id);
    return [...this.items.values()]
      .flatMap(({ id, businessId, stage, workflow, scheduledFor }) =>
        !scheduledFor && stage === 'new' && workflow?.expiryAction === 'auto_cancel' && workflow.dueAt && workflow.dueAt <= now
          ? [{ businessId, id, dueAt: workflow.dueAt }] : [])
      .filter(order => !after || compare(order, after) > 0)
      .sort(compare).slice(0, limit);
  }

  async findWithIncidents(businessId: string) {
    return (await this.findByBusinessId(businessId)).filter(order => order.deliveryAttempts.length);
  }

  async findByIncidentId(businessId: string, incidentId: string) {
    return (await this.findWithIncidents(businessId)).find(order =>
      order.deliveryAttempts.some(attempt => attempt.id === incidentId)) ?? null;
  }

  async findByReceiptId(businessId: string, receiptId: string) {
    return structuredClone([...this.items.values()].find(order =>
      order.businessId === businessId && order.receiptId === receiptId) ?? null);
  }

  async findById(businessId: string, orderId: string): Promise<PedidosOrder | null> {
    const found = this.items.get(`${businessId}:${orderId}`);
    return found ? structuredClone(found) : null;
  }

  async findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosOrder | null> {
    const found = [...this.items.values()].find(
      (order) => order.businessId === businessId && order.idempotencyKey === idempotencyKey,
    );
    return found ? structuredClone(found) : null;
  }

  async insert(order: PedidosOrder): Promise<PedidosOrder> {
    this.items.set(`${order.businessId}:${order.id}`, structuredClone(order));
    return structuredClone(order);
  }

  async replace(order: PedidosOrder, expectedVersion: number): Promise<PedidosOrder | null> {
    const key = `${order.businessId}:${order.id}`;
    const stored = this.items.get(key);
    if (!stored || stored.version !== expectedVersion) return null;
    const saved = { ...structuredClone(order), version: expectedVersion + 1 };
    this.items.set(key, saved);
    return structuredClone(saved);
  }
}

class InMemoryPedidosAddressRepository extends PedidosAddressRepository {
  readonly items = new Map<string, PedidosCustomerAddress>();

  async findByBusinessId(businessId: string, normalizedPhone?: string): Promise<PedidosCustomerAddress[]> {
    return [...this.items.values()]
      .filter((item) => item.businessId === businessId && (!normalizedPhone || item.normalizedPhone === normalizedPhone))
      .map((item) => structuredClone(item));
  }

  async upsert(address: PedidosCustomerAddress): Promise<PedidosCustomerAddress> {
    const key = `${address.businessId}:${address.normalizedPhone}:${address.normalizedStreet}`;
    const existing = this.items.get(key);
    const saved = existing
      ? {
          ...existing,
          phone: address.phone,
          customerName: address.customerName,
          address: structuredClone(address.address),
          updatedAt: address.updatedAt,
        }
      : structuredClone(address);
    this.items.set(key, saved);
    return structuredClone(saved);
  }
}

class InMemoryPedidosPaymentJournalRepository extends PedidosPaymentJournalRepository {
  readonly items: PedidosPaymentJournalEntry[] = [];
  readonly counters = new Map<string, number>();

  async nextReference(businessId: string): Promise<string> {
    const seq = (this.counters.get(businessId) ?? 0) + 1;
    this.counters.set(businessId, seq);
    return `COB-${String(seq).padStart(4, '0')}`;
  }

  async findByBusinessId(businessId: string): Promise<PedidosPaymentJournalEntry[]> {
    return this.items.filter((entry) => entry.businessId === businessId).map((entry) => structuredClone(entry));
  }

  async findByOrderId(businessId: string, orderId: string): Promise<PedidosPaymentJournalEntry[]> {
    return this.items
      .filter((entry) => entry.businessId === businessId && entry.orderId === orderId)
      .map((entry) => structuredClone(entry));
  }

  async findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosPaymentJournalEntry | null> {
    const found = this.items.find(
      (entry) => entry.businessId === businessId && entry.idempotencyKey === idempotencyKey,
    );
    return found ? structuredClone(found) : null;
  }

  async insert(entry: PedidosPaymentJournalEntry): Promise<PedidosPaymentJournalEntry> {
    this.items.push(structuredClone(entry));
    return structuredClone(entry);
  }
}

function setupOperation(published = true, conversations?: PedidosConversationRepository) {
  const base = setupPedidos();
  if (published) {
    const now = base.clock.now();
    for (const [id, profile] of [[BUSINESS_ID, 'food'], [OTHER_BUSINESS_ID, 'general']] as const) {
      const config = ensureSeeded(newPedidosConfiguration(id, now), profile, now);
      base.repository.items.set(id, { ...completeConfiguration(config, now), version: 1 });
    }
  }
  const access = new FakeBusinessAccessChecks();
  const orders = new InMemoryPedidosOrderRepository();
  const addresses = new InMemoryPedidosAddressRepository();
  const journal = new InMemoryPedidosPaymentJournalRepository();
  const writes = new PedidosWrites();
  const operation = new PedidosOperationService(
    access,
    base.directory,
    base.store,
    orders,
    addresses,
    journal,
    base.clock,
    writes,
    {
      async run<T>(work: () => Promise<T>) {
        const before = structuredClone(orders.items);
        const entries = structuredClone(journal.items);
        try {
          return await work();
        } catch (error) {
          orders.items.clear();
          before.forEach((value, key) => orders.items.set(key, value));
          journal.items.splice(0, journal.items.length, ...entries);
          throw error;
        }
      },
    },
    base.boardLayouts,
    base.profiles,
    base.scheduleReader,
    conversations,
  );
  return { ...base, access, orders, addresses, journal, operation, writes };
}

function sampleCreateCommand(overrides: Partial<CreateOrderCommand> = {}): CreateOrderCommand {
  return {
    customerName: 'Mateo Silva',
    customerPhone: '+57 311 222 3344',
    items: [{ name: 'Cappuccino', quantity: 2, unitPrice: 10000 }],
    shippingFee: 5000,
    modality: 'delivery',
    address: { street: 'Carrera 15 # 80-10', city: 'Bogota' },
    paymentMethod: 'cod',
    ...overrides,
  };
}

it('does not operate on suggested defaults or an unpublished first draft', async () => {
  const { operation, service, orders } = setupOperation(false);
  const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
  await assert.rejects(operation.listWorkspace(admin), PedidosIncompleteError);
  await service.get(BOSS, BUSINESS_ID);
  await assert.rejects(operation.createOrder(admin, sampleCreateCommand()), PedidosIncompleteError);
  await assert.rejects(operation.publishedPolicy(BUSINESS_ID), PedidosBusinessNotFoundError);
  assert.equal(orders.items.size, 0);
  await service.complete(BOSS, BUSINESS_ID);
  assert.equal((await operation.listWorkspace(admin)).configReady, true);
});

describe('ScheduledOrdersWorker', () => {
  async function setupScheduled() {
    const { operation, orders, directory, writes, clock } = setupOperation();
    const worker = new ScheduledOrdersWorker(orders, directory, writes, clock);
    const caller = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    const scheduledFor = new Date(clock.now().getTime() + 1000).toISOString();
    const order = await operation.createOrder(caller, sampleCreateCommand({ scheduledFor }));
    return { worker, orders, directory, clock, order };
  }

  it('waits for the deadline and activates once across overlapping and repeated ticks', async () => {
    const { worker, orders, clock, order } = await setupScheduled();
    await worker.tick();
    assert.deepEqual(await orders.findById(BUSINESS_ID, order.id), order);
    clock.advance(1000);
    await Promise.all([worker.tick(), worker.tick()]);
    await worker.tick();
    const saved = await orders.findById(BUSINESS_ID, order.id);
    assert.ok(saved);
    assert.equal(saved.version, order.version + 1);
    assert.equal(saved.scheduledFor, null);
    assert.equal(saved.stage, 'new');
    assert.equal(saved.statusHistory.length, order.statusHistory.length + 1);
    assert.equal(saved.operatorTrail.length, order.operatorTrail.length + 1);
  });

  it('leaves paused, deleted and disabled businesses untouched until eligible', async () => {
    const { worker, orders, directory, clock, order } = await setupScheduled();
    clock.advance(2000);
    directory.set(aBusiness({ status: 'paused' }));
    await worker.tick();
    directory.businesses.delete(BUSINESS_ID);
    await worker.tick();
    directory.set(aBusiness({ modules: [] }));
    await worker.tick();
    assert.deepEqual(await orders.findById(BUSINESS_ID, order.id), order);
    directory.set(aBusiness());
    await worker.tick();
    assert.equal((await orders.findById(BUSINESS_ID, order.id))?.scheduledFor, null);
  });

  it('rechecks a rescheduled order and continues after an individual failure', async () => {
    const { worker, orders, clock, order } = await setupScheduled();
    clock.advance(3000);
    await orders.insert({ ...order, id: 'failed', scheduledFor: new Date(clock.now().getTime() - 1000) });
    await orders.insert({ ...order, id: 'last', scheduledFor: clock.now() });
    const read = orders.findById.bind(orders);
    const later = new Date(clock.now().getTime() + 1000);
    orders.findById = async (businessId, id) => {
      if (id === 'failed') throw new Error('Failed to read order');
      if (id === order.id) await orders.replace({ ...order, scheduledFor: later }, order.version);
      return read(businessId, id);
    };
    await worker.tick();
    assert.deepEqual((await read(BUSINESS_ID, order.id))?.scheduledFor, later);
    assert.equal((await read(BUSINESS_ID, 'last'))?.scheduledFor, null);
  });

  it('advances past a full batch of paused orders with the same deadline', async () => {
    const { worker, orders, directory, clock, order } = await setupScheduled();
    directory.set(aBusiness({ id: OTHER_BUSINESS_ID, status: 'paused' }));
    for (let i = 0; i < SCHEDULED_BATCH_SIZE; i++) {
      await orders.insert({ ...order, id: String(i), businessId: OTHER_BUSINESS_ID });
    }
    clock.advance(2000);
    await orders.replace({ ...order, scheduledFor: clock.now() }, order.version);
    await worker.tick();
    assert.ok((await orders.findById(BUSINESS_ID, order.id))?.scheduledFor);
    await worker.tick();
    assert.equal((await orders.findById(BUSINESS_ID, order.id))?.scheduledFor, null);
  });
});

describe('StorefrontService', () => {
  it('only resolves a public reference for the pending manual order in its own business', async () => {
    const { operation, orders, writes, clock } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    const shop = new StorefrontService({ async get() { return null; } }, operation, orders, writes, clock);
    const key = randomUUID();
    const order = await operation.createOrder(admin, sampleCreateCommand(), key);
    assert.ok(order.receiptId && order.receiptId !== order.id);
    const id = order.receiptId;
    assert.equal((await operation.createOrder(admin, sampleCreateCommand(), key)).receiptId, id);
    assert.deepEqual(await shop.checkout(BUSINESS_ID, id), {
      id, code: order.code, currency: order.currency, total: order.total,
      businessName: (await operation.publishedPolicy(BUSINESS_ID)).name,
    });
    await assert.rejects(shop.checkout(BUSINESS_ID, order.id), PedidosOrderNotFoundError);
    await assert.rejects(shop.checkout(OTHER_BUSINESS_ID, id), PedidosOrderNotFoundError);
    await operation.recordPayment(admin, order.id, { expectedVersion: 1, paid: true, receivedAmount: order.total });
    await assert.rejects(shop.checkout(BUSINESS_ID, id), PedidosOrderNotFoundError);
    const cancelled = await operation.createOrder(admin, sampleCreateCommand());
    await operation.cancelOrder(admin, cancelled.id, { expectedVersion: 1, cause: 'customer_request' });
    await assert.rejects(shop.checkout(BUSINESS_ID, cancelled.receiptId!), PedidosOrderNotFoundError);
  });

  it('recovers the original receipt across item order and version changes without accepting a different purchase', async () => {
    const { service, operation, orders, writes, clock, scheduleReader } = setupOperation();
    await service.get(BOSS, BUSINESS_ID);
    await service.complete(BOSS, BUSINESS_ID);
    const catalog = {
      version: 1,
      products: ['coffee', 'tea'].map(id => ({
        id, name: id, category: 'Drinks', description: '', price: 10000.25, available: true,
        createdAt: clock.now().toISOString(),
      })),
    };
    const shop = new StorefrontService({ async get() { return catalog; } },
      operation, orders, writes, clock);
    const { policyVersion } = await shop.storefront(BUSINESS_ID);
    const input: StorefrontOrder = {
      catalogVersion: 1, policyVersion, customerName: 'Laura', customerPhone: '3101234567',
      modality: 'delivery', address: 'Calle 10', promotion: false,
      items: [{ productId: 'coffee', quantity: 2 }, { productId: 'tea', quantity: 1 }],
    };
    const key = randomUUID();
    for (const [field, value] of [
      ['customerName', '  '], ['customerName', ' X '], ['customerPhone', 'tel:3101234567'],
      ['customerPhone', '123456'], ['customerPhone', '1234567890123456'],
      ['address', undefined], ['address', '  '], ['address', '1 2 3 4'],
    ] as const) {
      await assert.rejects(shop.placeOrder(BUSINESS_ID, { ...input, [field]: value }, key),
        error => error instanceof InvalidPedidosDataError && !!error.fields[field]);
    }
    assert.equal(orders.items.size, 0);
    const saved = await shop.placeOrder(BUSINESS_ID, {
      ...input, customerName: ' Laura  ', customerPhone: ' 3101234567 ', address: ' Calle 10  ',
    }, key);
    const stored = await orders.findById(BUSINESS_ID, saved.id);
    assert.equal(stored?.customerName, input.customerName);
    assert.equal(stored?.customerPhone, input.customerPhone);
    assert.equal(stored?.address?.street, input.address);
    assert.equal(saved.total, 36000.75);
    assert.deepEqual(await shop.checkout(BUSINESS_ID, saved.id), {
      ...saved, businessName: (await operation.publishedPolicy(BUSINESS_ID)).name,
    });
    catalog.version++;
    catalog.products[0].available = false;
    scheduleReader.openNow = false;
    const replay = { ...input, catalogVersion: 2, policyVersion: policyVersion + 1, items: [...input.items].reverse() };
    assert.deepEqual(await shop.placeOrder(BUSINESS_ID, replay, key), saved);
    await assert.rejects(shop.placeOrder(BUSINESS_ID, input, randomUUID()), ConcurrentPedidosChangeError);
    for (const change of [
      { customerName: 'Luisa' }, { customerPhone: '3101234568' }, { address: 'Otra calle' }, { promotion: true },
      { items: [{ productId: 'coffee', quantity: 3 }] },
      { items: [{ ...input.items[0], variant: 'large' }, input.items[1]] },
    ]) {
      await assert.rejects(shop.placeOrder(BUSINESS_ID, { ...input, ...change }, key), PedidosIdempotencyConflictError);
    }
    assert.equal(orders.items.size, 1);
    assert.equal(orders.counters.get(BUSINESS_ID), 1);
    scheduleReader.openNow = true;
    catalog.products[0].available = true;
    const pickup = { ...input, catalogVersion: 2, modality: 'pickup' as const, address: undefined };
    const pickupKey = randomUUID();
    const collected = await shop.placeOrder(BUSINESS_ID, pickup, pickupKey);
    const order = await orders.findById(BUSINESS_ID, collected.id);
    assert.equal(order?.modality, 'pickup');
    assert.equal(order?.address, undefined);
    assert.deepEqual(await shop.placeOrder(BUSINESS_ID, { ...pickup, address: 'Ignored' }, pickupKey), collected);
    assert.equal(orders.items.size, 2);
  });
});

describe('PedidosOperationService', () => {
  it('isolates incidents by business and checks current stages on each read and write', async () => {
    const { operation, service, access } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    const other = { ...admin, email: OTHER_BOSS, businessId: OTHER_BUSINESS_ID };
    const operator = (stage: string) => ({ ...admin, email: stage + '@example.test', role: 'operator' as const });
    for (const stage of ['preparation', 'dispatch', 'confirmation'] as const) {
      await service.createOperator(BOSS, BUSINESS_ID, { name: 'Test ' + stage, email: operator(stage).email, stages: [stage] });
    }
    const created = await operation.createOrder(admin, sampleCreateCommand({ confirmOnCreate: true }));
    await operation.transitionOrder(admin, created.id, { toStage: 'preparing', expectedVersion: 1 });
    await operation.transitionOrder(admin, created.id, { toStage: 'ready', expectedVersion: 2 });
    const failed = await operation.recordDeliveryFailure(operator('dispatch'), created.id,
      { motive: 'no_answer', outcome: 'retry', expectedVersion: 3 });
    const id = failed.deliveryAttempts[0].id;
    const input = { expectedVersion: 4, resolution: 'tomorrow' as const, notes: 'Call on arrival', recipientName: 'Ana' };
    assert.deepEqual(await operation.listIncidents(other), []);
    await assert.rejects(operation.getIncident(other, id), PedidosOrderNotFoundError);
    await assert.rejects(operation.resolveIncident(other, id, input), PedidosOrderNotFoundError);
    const prep = operator('preparation');
    await assert.rejects(operation.listIncidents(prep), PedidosOperationForbiddenError);
    await assert.rejects(operation.getIncident(prep, id), PedidosOperationForbiddenError);
    await assert.rejects(operation.openIncident(prep, id, input), PedidosOperationForbiddenError);
    await assert.rejects(operation.resolveIncident(prep, id, input), PedidosOperationForbiddenError);
    const confirm = operator('confirmation');
    assert.equal((await operation.listIncidents(confirm))[0].id, id);
    const { incident } = await operation.resolveIncident(confirm, id, input);
    assert.equal(incident.resolvedBy, confirm.email);
    access.revokedOperators.add(BUSINESS_ID + ':' + confirm.email);
    await assert.rejects(operation.getIncident(confirm, id), PedidosOperationForbiddenError);
  });


  for (const action of ['creation', 'payment', 'delivery'] as const) {
    for (const [unitPrice, shippingFee, extra, total, received, change] of [
      [25000.15, 0, 0, 75000.45, 75000.45, 0],
      [25000.15, 0, 0, 75000.45, 75000.50, 0.05],
      [25000.15, 0.1, 0.2, 75000.75, 75000.75, 0],
      [25000.15, 4500.33, 249.99, 79750.77, 79750.77, 0],
      [25000, 0, 0, 75000, 75000, 0],
    ]) {
      it(`records one exact receipt on ${action} for ${received} against ${total}`, async () => {
        const { operation, journal } = setupOperation();
        const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
        const command = sampleCreateCommand({
          items: [{ name: 'Coffee', quantity: 3, unitPrice }],
          shippingFee,
          extraCharges: extra ? [{ label: 'Packaging', amount: extra }] : [],
          ...(action === 'creation' ? { paid: true, paidWith: received } : {}),
        });
        const created = await operation.createOrder(admin, command, 'create-precision');
        assert.equal(created.total, total);
        assert.equal(created.subtotal, unitPrice === 25000 ? 75000 : 75000.45);
        let order = created;
        if (action === 'delivery') {
          for (const toStage of ['confirmed', 'preparing', 'ready', 'in_transit'] as const) {
            order = await operation.transitionOrder(admin, order.id, { expectedVersion: order.version, toStage });
          }
          const result = await operation.closeDelivery(admin, order.id, {
            expectedVersion: order.version, receivedAmount: received,
          }, 'close-precision');
          order = result.order;
          assert.equal(order.stage, 'delivered');
          assert.equal(order.paymentClosing?.changeAmount, change);
        } else if (action === 'payment') {
          const result = await operation.recordPayment(admin, order.id, {
            expectedVersion: order.version, paid: true, paymentMethod: 'cash', receivedAmount: received,
          }, 'payment-precision');
          order = result.order;
        }
        assert.equal(order.paid, true);
        assert.equal(order.paidWith, received);
        assert.equal(journal.items.length, 1);
        assert.equal(journal.items[0].expectedAmount, total);
        assert.equal(journal.items[0].netAmount, total);
        assert.equal(journal.items[0].receivedAmount, received);
        assert.equal(journal.items[0].changeAmount, change);
      });
    }

    it(`rejects a one-cent shortfall on ${action} without persisting changes`, async () => {
      const { operation, orders, journal } = setupOperation();
      const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
      const command = sampleCreateCommand({
        items: [{ name: 'Coffee', quantity: 3, unitPrice: 25000.15 }],
        shippingFee: 0,
      });
      if (action === 'creation') {
        await assert.rejects(operation.createOrder(admin, { ...command, paid: true, paidWith: 75000.44 }), InvalidPedidosDataError);
        assert.equal(orders.items.size, 0);
      } else {
        const created = await operation.createOrder(admin, command);
        const legacy: PedidosOrder = {
          ...created, total: 75000.45000000001, stage: action === 'delivery' ? 'in_transit' : 'new',
        };
        orders.items.set(`${BUSINESS_ID}:${created.id}`, structuredClone(legacy));
        const collect = (receivedAmount: number) => {
          const input = { expectedVersion: legacy.version, receivedAmount };
          return action === 'delivery'
            ? operation.closeDelivery(admin, legacy.id, input)
            : operation.recordPayment(admin, legacy.id, { ...input, paid: true, paymentMethod: 'cash' });
        };
        await assert.rejects(collect(75000.44), InvalidPedidosDataError);
        assert.deepEqual(await orders.findById(BUSINESS_ID, legacy.id), legacy);
        assert.equal(journal.items.length, 0);
        const result = await collect(75000.45);
        assert.equal(result.order.total, 75000.45);
        assert.equal(result.journalEntry?.expectedAmount, 75000.45);
        assert.equal(result.journalEntry?.changeAmount, 0);
      }
      assert.equal(journal.items.length, action === 'creation' ? 0 : 1);
    });
  }

  it('replays recordPayment idempotently with the same key even when expectedVersion is now stale', async () => {
    const { operation, journal } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    const created = await operation.createOrder(
      admin,
      sampleCreateCommand({
        items: [{ name: 'Combo', quantity: 1, unitPrice: 32000 }],
        shippingFee: 0,
      }),
    );

    const first = await operation.recordPayment(
      admin,
      created.id,
      { expectedVersion: created.version, paid: true, paymentMethod: 'cash' },
      'pay-retry-same-key',
    );
    const replay = await operation.recordPayment(
      admin,
      created.id,
      { expectedVersion: created.version, paid: true, paymentMethod: 'cash' },
      'pay-retry-same-key',
    );

    assert.equal(first.order.paid, true);
    assert.equal(replay.order.paid, true);
    assert.equal(replay.order.version, first.order.version);
    assert.equal(replay.journalEntry?.id, first.journalEntry?.id);
    assert.equal(journal.items.length, 1);
  });

  it('runs the full delivery lifecycle, auto-saves customer address, and records payment journal', async () => {
    const { operation } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };

    const created = await operation.createOrder(admin, sampleCreateCommand());
    assert.equal(created.code, 'P-001');
    assert.equal(created.version, 1);
    assert.equal(created.total, 25000);
    assert.equal(created.stage, 'new');

    const savedAddresses = await operation.listAddresses(admin, '3112223344');
    assert.equal(savedAddresses.length, 0); // normalizedPhone includes 57 prefix
    const matchedAddresses = await operation.listAddresses(admin, '+57 311-222-3344');
    assert.equal(matchedAddresses.length, 1);
    assert.equal(matchedAddresses[0].address.street, 'Carrera 15 # 80-10');

    const confirmed = await operation.transitionOrder(admin, created.id, { expectedVersion: 1, toStage: 'confirmed' });
    assert.equal(confirmed.version, 2);
    const preparing = await operation.transitionOrder(admin, created.id, { expectedVersion: 2, toStage: 'preparing' });
    const ready = await operation.transitionOrder(admin, created.id, { expectedVersion: 3, toStage: 'ready' });
    const withLogistics = await operation.updateLogistics(admin, created.id, {
      expectedVersion: ready.version,
      carrier: 'own_courier',
      courierName: 'Juan',
    });
    const inTransit = await operation.transitionOrder(admin, created.id, {
      expectedVersion: withLogistics.version,
      toStage: 'in_transit',
    });

    const closed = await operation.closeDelivery(admin, created.id, {
      expectedVersion: inTransit.version,
      receivedAmount: 30000,
    });
    assert.equal(closed.order.stage, 'delivered');
    assert.equal(closed.order.paid, true);
    assert.equal(closed.order.paymentClosing?.changeAmount, 5000);
    assert.equal(closed.journalEntry?.reference, 'COB-0001');

    const workspace = await operation.listWorkspace(admin);
    assert.equal(workspace.orders.length, 1);
    assert.equal(workspace.addresses.length, 1);
    assert.equal(workspace.journal.length, 1);
  });

  it('replays idempotent requests and throws 409 on payload mismatch for createOrder, closeDelivery, and recordPayment', async () => {
    const { operation } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    const cmd = sampleCreateCommand({ modality: 'pickup', address: undefined, paymentMethod: 'cash' });

    // Invalid key format rejected with 400
    await assert.rejects(
      operation.createOrder(admin, cmd, 'short'),
      (error: unknown) => error instanceof InvalidPedidosDataError && error.code === 'invalid-pedidos-data',
    );

    const first = await operation.createOrder(admin, cmd, 'create-order-key-01');
    const replay = await operation.createOrder(admin, cmd, 'create-order-key-01');
    assert.equal(replay.id, first.id);
    assert.equal(replay.code, 'P-001');

    await assert.rejects(
      operation.createOrder(admin, { ...cmd, customerName: 'Different Name' }, 'create-order-key-01'),
      (error: unknown) => error instanceof PedidosIdempotencyConflictError && error.code === 'idempotency-key-reused',
    );

    // Record payment idempotency
    const payFirst = await operation.recordPayment(
      admin,
      first.id,
      { expectedVersion: 1, paid: true, receivedAmount: 20000 },
      'pay-order-key-01',
    );
    assert.equal(payFirst.journalEntry?.reference, 'COB-0001');

    const payReplay = await operation.recordPayment(
      admin,
      first.id,
      { expectedVersion: 1, paid: true, receivedAmount: 20000 },
      'pay-order-key-01',
    );
    assert.equal(payReplay.journalEntry?.id, payFirst.journalEntry?.id);

    await assert.rejects(
      operation.recordPayment(
        admin,
        first.id,
        { expectedVersion: 2, paid: true, receivedAmount: 25000 },
        'pay-order-key-01',
      ),
      PedidosIdempotencyConflictError,
    );

    // Advance pickup order to ready and test closeDelivery idempotency
    const v3 = await operation.transitionOrder(admin, first.id, { expectedVersion: 2, toStage: 'confirmed' });
    const v4 = await operation.transitionOrder(admin, first.id, { expectedVersion: v3.version, toStage: 'preparing' });
    const v5 = await operation.transitionOrder(admin, first.id, { expectedVersion: v4.version, toStage: 'ready' });

    const closeFirst = await operation.closeDelivery(
      admin,
      first.id,
      { expectedVersion: v5.version },
      'close-order-key-01',
    );
    const closeReplay = await operation.closeDelivery(
      admin,
      first.id,
      { expectedVersion: v5.version },
      'close-order-key-01',
    );
    assert.ok(closeFirst.journalEntry);
    assert.equal(closeReplay.journalEntry?.id, closeFirst.journalEntry.id);

    await assert.rejects(
      operation.closeDelivery(
        admin,
        first.id,
        { expectedVersion: v5.version, recipientName: 'Someone Else' },
        'close-order-key-01',
      ),
      PedidosIdempotencyConflictError,
    );
  });

  it('rejects stale versions, isolates businesses, and enforces live operator revocation', async () => {
    const { service, operation } = setupOperation();
    const adminA = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    const adminB = { email: OTHER_BOSS, businessId: OTHER_BUSINESS_ID, role: 'admin' as const };

    const created = await operation.createOrder(adminA, sampleCreateCommand());
    await operation.transitionOrder(adminA, created.id, { expectedVersion: 1, toStage: 'confirmed' });

    // Stale version conflict
    await assert.rejects(
      operation.transitionOrder(adminA, created.id, { expectedVersion: 1, toStage: 'preparing' }),
      (error: unknown) => error instanceof StalePedidosOrderError && error.code === 'stale-order',
    );

    // Cross-business isolation
    await assert.rejects(operation.getOrder(adminB, created.id), PedidosOrderNotFoundError);
    await assert.rejects(
      operation.transitionOrder(adminB, created.id, { expectedVersion: 2, toStage: 'preparing' }),
      PedidosOrderNotFoundError,
    );

    // Create operator, verify access works, then delete operator from configuration and verify immediate revocation
    const configWithOp = await service.createOperator(BOSS, BUSINESS_ID, {
      name: 'Elena Prep',
      email: 'elena@cafecentral.co',
      stages: ['preparation'],
    });
    const operatorId = configWithOp.created!.id;
    const opCaller = { email: 'elena@cafecentral.co', businessId: BUSINESS_ID, role: 'operator' as const };

    const preparing = await operation.transitionOrder(opCaller, created.id, {
      expectedVersion: 2,
      toStage: 'preparing',
    });
    assert.equal(preparing.stage, 'preparing');

    await service.deleteOperator(BOSS, BUSINESS_ID, operatorId);

    await assert.rejects(
      operation.transitionOrder(opCaller, created.id, { expectedVersion: 3, toStage: 'ready' }),
      (error: unknown) => error instanceof PedidosOperationForbiddenError && error.code === 'pedidos-operation-forbidden',
    );
  });

  it('uses published confirmation settings across drafts, replays and scheduled activation', async () => {
    const { service, operation, clock, orders, directory, writes } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
    await service.changeProfile(BOSS, BUSINESS_ID, 'general');
    await service.complete(BOSS, BUSINESS_ID);
    await service.changeProfile(BOSS, BUSINESS_ID, 'food');
    const input = sampleCreateCommand();
    const created = await operation.createOrder(admin, input, 'confirm-001');
    assert.equal(created.stage, 'confirmed');
    assert.deepEqual(await operation.createOrder(admin, input, 'confirm-001'), created);
    const scheduled = await operation.createOrder(admin, { ...input, scheduledFor: new Date(clock.now().getTime() + 1000).toISOString() });
    await service.complete(BOSS, BUSINESS_ID);
    clock.advance(1000);
    await new ScheduledOrdersWorker(orders, directory, writes, clock).tick();
    assert.equal((await orders.findById(BUSINESS_ID, scheduled.id))?.stage, 'confirmed');
    assert.equal((await operation.createOrder(admin, input)).stage, 'new');
  });

  it('reads active policy from publishedSnapshot during draft edits and enforces all commercial & cash rules', async () => {
    const { service, operation, scheduleReader } = setupOperation();
    const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };

    // Publish initial food config (delivery/pickup/on_site, fixed shipping 6000, min order 20000, outOfHours=reject)
    const initial = await service.get(BOSS, BUSINESS_ID);
    await service.updatePayments(BOSS, BUSINESS_ID, {
      ...initial.configuration.payments,
      methods: ['cash_on_delivery', 'bank_transfer'],
      requirePrepaymentBeforePrep: true,
      cancellationLimit: 'before_confirmation',
    });
    await service.complete(BOSS, BUSINESS_ID);

    // Now make an unpublished draft edit (switch to services profile: on_site only, no delivery!)
    await service.changeProfile(BOSS, BUSINESS_ID, 'services');

    // Workspace MUST still report the published snapshot policy!
    const workspace = await operation.listWorkspace(admin);
    assert.equal(workspace.actor.canCollectCash, true);
    assert.equal(workspace.policy.usingPublishedSnapshot, true);
    assert.equal(workspace.policy.profile, 'food');
    assert.deepEqual(workspace.policy.modalities, ['delivery', 'pickup', 'on_site']);
    assert.deepEqual(workspace.policy.allowedOrderPaymentMethods, ['cod', 'transfer']);
    assert.equal(workspace.policy.requirePrepaymentBeforePrep, true);
    assert.equal(workspace.policy.cancellationLimit, 'before_confirmation');
    assert.equal(workspace.policy.openNow, true);

    // Disabled payment method ('card') rejected by published policy
    await assert.rejects(
      operation.createOrder(admin, sampleCreateCommand({ paymentMethod: 'card' })),
      (error: unknown) => error instanceof InvalidPedidosDataError && Boolean(error.fields.paymentMethod),
    );

    // Minimum order enforced for delivery (below 20000 rejected)
    await assert.rejects(
      operation.createOrder(
        admin,
        sampleCreateCommand({ items: [{ name: 'Espresso', quantity: 1, unitPrice: 8000 }] }),
      ),
      (error: unknown) =>
        error instanceof InvalidPedidosDataError && error.fields.total?.includes('below-minimum-order'),
    );

    // Out-of-hours rejection when closed
    scheduleReader.openNow = false;
    await assert.rejects(
      operation.createOrder(admin, sampleCreateCommand()),
      (error: unknown) => error instanceof PedidosOutOfHoursError && error.code === 'out-of-hours',
    );
    scheduleReader.openNow = true;

    // Create delivery order with omitted shippingFee -> gets published flatShippingFee (6000)
    const order = await operation.createOrder(admin, sampleCreateCommand({ shippingFee: undefined }));
    assert.equal(order.shippingFee, 6000);
    assert.equal(order.total, 26000);

    // Create operator with confirmation+preparation+dispatch stages and canCollectCash=false
    const opState = await service.createOperator(BOSS, BUSINESS_ID, {
      name: 'Diego Op',
      email: 'diego@cafecentral.co',
      stages: ['confirmation', 'preparation', 'dispatch'],
      canCollectCash: false,
    });
    const opId = opState.created!.id;
    const opCaller = { email: 'diego@cafecentral.co', businessId: BUSINESS_ID, role: 'operator' as const };

    const opWorkspace = await operation.listWorkspace(opCaller);
    assert.equal(opWorkspace.actor.canCollectCash, false);

    // Confirm order
    const confirmed = await operation.transitionOrder(opCaller, order.id, {
      expectedVersion: order.version,
      toStage: 'confirmed',
    });

    // cancellationLimit='before_confirmation' blocks operator from cancelling confirmed order
    await assert.rejects(
      operation.cancelOrder(opCaller, order.id, { expectedVersion: confirmed.version, cause: 'customer_request' }),
      PedidosOperationForbiddenError,
    );

    // requirePrepaymentBeforePrep blocks moving unpaid confirmed order to preparing
    await assert.rejects(
      operation.transitionOrder(opCaller, order.id, { expectedVersion: confirmed.version, toStage: 'preparing' }),
      InvalidOrderTransitionError,
    );

    // Operator without canCollectCash gets 403 on recordPayment
    await assert.rejects(
      operation.recordPayment(opCaller, order.id, { expectedVersion: confirmed.version, paid: true }),
      PedidosOperationForbiddenError,
    );

    // Admin grants canCollectCash=true -> operator can immediately record payment!
    await service.updateOperator(BOSS, BUSINESS_ID, opId, {
      name: 'Diego Op',
      email: 'diego@cafecentral.co',
      stages: ['confirmation', 'preparation', 'dispatch'],
      canCollectCash: true,
    });

    const paidResult = await operation.recordPayment(opCaller, order.id, {
      expectedVersion: confirmed.version,
      paid: true,
    });
    assert.equal(paidResult.order.paid, true);
    assert.equal(paidResult.journalEntry?.authorizedBy, 'diego@cafecentral.co');

    // Now preparing succeeds!
    const preparing = await operation.transitionOrder(opCaller, order.id, {
      expectedVersion: paidResult.order.version,
      toStage: 'preparing',
    });
    assert.equal(preparing.stage, 'preparing');

    // Revoke cash permission immediately and verify next unpaid delivery close is blocked with 403
    await service.updateOperator(BOSS, BUSINESS_ID, opId, {
      name: 'Diego Op',
      email: 'diego@cafecentral.co',
      stages: ['confirmation', 'preparation', 'dispatch'],
      canCollectCash: false,
    });

    const secondOrder = await operation.createOrder(admin, sampleCreateCommand({ confirmOnCreate: true }));
    await operation.recordPayment(admin, secondOrder.id, { expectedVersion: secondOrder.version, paid: true });
    // Now mark unpaid again after preparing -> ready -> in_transit to test unpaid closeDelivery
    const sPrep = await operation.transitionOrder(admin, secondOrder.id, { expectedVersion: 2, toStage: 'preparing' });
    const sReady = await operation.transitionOrder(admin, secondOrder.id, {
      expectedVersion: sPrep.version,
      toStage: 'ready',
    });
    const sTransit = await operation.transitionOrder(admin, secondOrder.id, {
      expectedVersion: sReady.version,
      toStage: 'in_transit',
    });
    const sUnpaid = await operation.recordPayment(admin, secondOrder.id, {
      expectedVersion: sTransit.version,
      paid: false,
      note: 'Wrong order',
    });

    await assert.rejects(
      operation.closeDelivery(opCaller, secondOrder.id, {
        expectedVersion: sUnpaid.order.version,
        receivedAmount: 30000,
      }),
      PedidosOperationForbiddenError,
    );
  });
});


describe('Pedidos operator authorization and creation receipts', () => {
  const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };

  it('requires closing for pickup, rechecks permissions on replay and never collects twice', async () => {
    const { operation, service, journal } = setupOperation();
    const dispatch = { ...admin, role: 'operator' as const, email: 'dispatch@example.test' };
    const cashier = { ...dispatch, email: 'cashier@example.test' };
    await service.createOperator(BOSS, BUSINESS_ID, {
      name: 'Dispatch', email: dispatch.email, stages: ['dispatch'], canCollectCash: false,
    });
    await service.createOperator(BOSS, BUSINESS_ID, {
      name: 'Cashier', email: cashier.email, stages: ['confirmation'], canCollectCash: true,
    });
    const readyOrder = async (paid: boolean) => {
      let order = await operation.createOrder(admin, sampleCreateCommand({ modality: 'pickup', paid }));
      for (const toStage of ['confirmed', 'preparing', 'ready'] as const) {
        order = await operation.transitionOrder(admin, order.id, { expectedVersion: order.version, toStage });
      }
      return order;
    };
    const order = await readyOrder(false);
    const command = { expectedVersion: order.version, receivedAmount: order.total };
    const close = (actor: typeof dispatch | typeof admin) => operation.closeDelivery(actor, order.id, command, 'pickup-close');
    await assert.rejects(operation.transitionOrder(dispatch, order.id, {
      expectedVersion: order.version, toStage: 'delivered',
    }), InvalidOrderTransitionError);
    await assert.rejects(close(dispatch), PedidosOperationForbiddenError);
    await assert.rejects(close(cashier), PedidosOperationForbiddenError);
    assert.deepEqual((await operation.getOrder(admin, order.id)).order, order);
    assert.equal(journal.items.length, 0);
    const [first, replay] = await Promise.all([close(admin), close(admin)]);
    assert.deepEqual(first, replay);
    assert.equal(first.order.paymentClosing?.receiptReference, first.journalEntry?.reference);
    assert.equal(journal.items.length, 1);
    await assert.rejects(close(dispatch), PedidosOperationForbiddenError);
    await assert.rejects(close(cashier), PedidosOperationForbiddenError);
    await assert.rejects(operation.closeDelivery(admin, order.id, command, 'another-close'), StalePedidosOrderError);

    const paid = await readyOrder(true);
    const finish = () => operation.closeDelivery(dispatch, paid.id, { expectedVersion: paid.version }, 'pickup-prepaid');
    const prepaid = await finish();
    assert.deepEqual(await finish(), prepaid);
    assert.equal(prepaid.order.stage, 'delivered');
    assert.equal(prepaid.order.paymentClosing?.receivedAmount, 0);
    assert.equal(prepaid.journalEntry, undefined);
    assert.deepEqual(journal.items.map(entry => entry.netAmount), [order.total, paid.total, 0]);
  });

  it('refuses a second charge with a fresh key or no key and requires a reason to correct it', async () => {
    const { operation, journal } = setupOperation();
    const order = await operation.createOrder(admin, sampleCreateCommand({ paid: true, paidWith: 30000 }));
    const version = order.version;
    const charge = { expectedVersion: version, paid: true };
    await assert.rejects(operation.recordPayment(admin, order.id, charge), InvalidOrderTransitionError);
    await assert.rejects(operation.recordPayment(admin, order.id, { ...charge, receivedAmount: 30000 }, 'another-key'),
      InvalidOrderTransitionError);
    const correction = { expectedVersion: version, paid: false, note: '  ' };
    await assert.rejects(operation.recordPayment(admin, order.id, correction), InvalidPedidosDataError);
    assert.equal(journal.items.length, 1);
    const reversed = await operation.recordPayment(admin, order.id, { ...correction, note: ' Wrong order ' });
    assert.equal(reversed.journalEntry.outflow, 'reversal');
    assert.equal(reversed.journalEntry.reason, 'Wrong order');
    assert.equal(reversed.journalEntry.originalReference, journal.items[0].reference);
    assert.equal(reversed.journalEntry.balanceAfter, order.total);
    await operation.recordPayment(admin, order.id, { ...charge, expectedVersion: reversed.order.version });
    assert.deepEqual(journal.items.map(e => e.direction), ['in', 'out', 'in']);
    assert.equal(journal.items.reduce((sum, e) => sum + (e.direction === 'in' ? 1 : -1) * e.netAmount, 0), order.total);
  });

  it('only Cash may settle a paid cancellation once, even with concurrent retries', async () => {
    const { operation, journal, service } = setupOperation();
    const email = 'staff@example.test';
    await service.createOperator(BOSS, BUSINESS_ID, { name: 'Staff', email, stages: ['confirmation'], canCollectCash: false });
    const operator = { ...admin, email, role: 'operator' as const };
    const order = await operation.createOrder(admin, sampleCreateCommand({ paid: true, paidWith: 30000 }));
    const input = { expectedVersion: order.version, paid: false, refund: true, note: 'Customer refunded' };
    await assert.rejects(operation.recordPayment(admin, order.id, input), InvalidOrderTransitionError);
    const cancelled = await operation.cancelOrder(admin, order.id, { expectedVersion: order.version, cause: 'customer_request' });
    const refund = { ...input, expectedVersion: cancelled.version };
    await assert.rejects(operation.recordPayment(operator, order.id, refund), PedidosOperationForbiddenError);
    await assert.rejects(operation.recordPayment(admin, order.id, { ...refund, refund: false }), InvalidOrderTransitionError);
    await assert.rejects(operation.recordPayment(admin, order.id, { ...refund, note: ' ' }), InvalidPedidosDataError);
    await assert.rejects(operation.recordPayment(admin, order.id, { ...refund, receivedAmount: 50 }), InvalidPedidosDataError);
    const run = () => operation.recordPayment(admin, order.id, refund, 'refund-key');
    const [result, replay] = await Promise.all([run(), run()]);
    assert.deepEqual(result, replay);
    assert.equal(result.order.stage, 'cancelled');
    assert.equal(result.order.cancellation?.refundStatus, 'refunded');
    assert.equal(result.order.paid, false);
    assert.equal(result.journalEntry.originalReference, journal.items[0].reference);
    assert.equal(result.journalEntry.outflow, 'refund');
    assert.equal(result.journalEntry.actorEmail, BOSS);
    assert.equal(result.journalEntry.balanceAfter, 0);
    assert.equal(result.journalEntry.netAmount, order.total);
    await assert.rejects(operation.recordPayment(admin, order.id, { ...refund, note: 'Other' }, 'refund-key'),
      PedidosIdempotencyConflictError);
    await assert.rejects(operation.recordPayment(admin, order.id, { ...refund, expectedVersion: result.order.version },
      'other-refund-key'), InvalidOrderTransitionError);
    assert.deepEqual(journal.items.map(e => [e.direction, e.netAmount]), [['in', order.total], ['out', order.total]]);
    assert.deepEqual((await operation.getOrder(operator, order.id)).journal, []);
  });

  it('blocks outflows against a historically duplicated receipt until reconciled', async () => {
    const { operation, journal } = setupOperation();
    const order = await operation.createOrder(admin, sampleCreateCommand({ paid: true }));
    journal.items.push({ ...journal.items[0], reference: 'COB-0002' });
    await assert.rejects(operation.recordPayment(admin, order.id, {
      expectedVersion: order.version, paid: false, note: 'Incorrect entry',
    }), /requires reconciliation/);
    assert.equal(journal.items.length, 2);
  });

  it('filters journals and checks stage permissions for every operator role', async () => {
    const { service, operation, clock } = setupOperation();
    const paid = await operation.createOrder(admin, sampleCreateCommand({ paid: true }));
    for (const stage of ['confirmation', 'preparation', 'dispatch'] as const) {
      for (const canCollectCash of [false, true]) {
        const email = `${stage}-${canCollectCash}@example.test`;
        await service.createOperator(BOSS, BUSINESS_ID, { name: `Test ${stage}`, email, stages: [stage], canCollectCash });
        const caller = { email, businessId: BUSINESS_ID, role: 'operator' as const };
        const workspace = await operation.listWorkspace(caller);
        const detail = await operation.getOrder(caller, paid.id);
        assert.equal(workspace.journal.length, canCollectCash ? 1 : 0);
        assert.equal(detail.journal.length, canCollectCash ? 1 : 0);
        if (canCollectCash) assert.equal((await operation.listJournal(caller)).length, 1);
        else {
          await assert.rejects(operation.listJournal(caller), PedidosOperationForbiddenError);
          await assert.rejects(operation.listJournal(caller, paid.id), PedidosOperationForbiddenError);
        }
        const create = () => operation.createOrder(caller, sampleCreateCommand());
        if (stage === 'confirmation') assert.equal((await create()).paid, false);
        else await assert.rejects(create(), PedidosOperationForbiddenError);
        const update = () => operation.updateLogistics(caller, paid.id, { expectedVersion: (workspace.orders.find(o => o.id === paid.id)!).version, trackingNumber: stage });
        if (stage === 'dispatch') await update();
        else await assert.rejects(update(), PedidosOperationForbiddenError);
        const target = await operation.createOrder(admin, sampleCreateCommand());
        const schedule = () => operation.scheduleOrder(caller, target.id, { expectedVersion: target.version, scheduledFor: new Date(clock.now().getTime() + 86400000).toISOString() });
        if (stage === 'confirmation') {
          const scheduled = await schedule();
          await operation.scheduleOrder(caller, target.id, { expectedVersion: scheduled.version, scheduledFor: null });
        } else {
          await assert.rejects(schedule(), PedidosOperationForbiddenError);
          await assert.rejects(operation.scheduleOrder(caller, target.id, { expectedVersion: target.version, scheduledFor: null }), PedidosOperationForbiddenError);
        }
        const address = () => operation.upsertAddress(caller, { phone: '+573001112233', customerName: 'Test Person', address: { street: 'Test street' } });
        if (stage === 'preparation') await assert.rejects(address(), PedidosOperationForbiddenError);
        else await address();
      }
    }
  });

  for (const action of ['payment', 'reversal', 'delivery'] as const) {
    it(`rolls back ${action} on a failed append and commits only once on retry`, async () => {
      const { operation, journal } = setupOperation();
      const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
      let order = await operation.createOrder(admin, sampleCreateCommand({ paid: action === 'reversal' }));
      if (action === 'delivery') {
        for (const toStage of ['confirmed', 'preparing', 'ready', 'in_transit'] as const) {
          if (toStage === 'in_transit') {
            order = await operation.updateLogistics(admin, order.id, {
              expectedVersion: order.version, carrier: 'own_courier', courierName: 'Juan',
            });
          }
          order = await operation.transitionOrder(admin, order.id, { expectedVersion: order.version, toStage });
        }
      }
      const before = await operation.getOrder(admin, order.id);
      const command = { expectedVersion: order.version, receivedAmount: 30000 };
      const execute = () => action === 'delivery'
        ? operation.closeDelivery(admin, order.id, command, 'test-close')
        : operation.recordPayment(admin, order.id, action === 'payment'
          ? { ...command, paid: true } : { expectedVersion: order.version, paid: false, note: 'Wrong order' }, 'test-payment');
      const insert = journal.insert.bind(journal);
      journal.insert = async () => { throw new Error('Append failed'); };
      await assert.rejects(execute(), /Append failed/);
      assert.deepEqual(await operation.getOrder(admin, order.id), before);
      journal.insert = insert;
      const committed = await execute();
      assert.equal(committed.order.version, order.version + 1);
      assert.deepEqual(await execute(), committed);
      assert.equal(journal.items.length, before.journal.length + 1);
    });
  }

  it('checks a manual creation without writing, scoped to business and current confirmation access', async () => {
    const { operation, service, orders, journal } = setupOperation();
    const email = 'confirmation@example.test';
    const caller = { email, businessId: BUSINESS_ID, role: 'operator' as const };
    const key = 'check-creation-01';
    const config = await service.createOperator(BOSS, BUSINESS_ID, {
      name: 'Operator', email, stages: ['confirmation'], canCollectCash: true,
    });
    await assert.rejects(operation.verifyOrderCreation(caller), InvalidPedidosDataError);
    await assert.rejects(operation.verifyOrderCreation(caller, 'bad'), InvalidPedidosDataError);
    assert.equal(await operation.verifyOrderCreation(caller, key), null);
    const input = sampleCreateCommand({ paid: true, paidWith: 30000 });
    const [created, found] = await Promise.all([
      operation.createOrder(caller, input, key),
      operation.verifyOrderCreation(caller, key),
    ]);
    assert.deepEqual(found, created);
    assert.deepEqual(await operation.verifyOrderCreation(caller, key), created);
    assert.equal(await operation.verifyOrderCreation({
      email: OTHER_BOSS, businessId: OTHER_BUSINESS_ID, role: 'admin',
    }, key), null);
    await service.updateOperator(BOSS, BUSINESS_ID, config.created!.id, {
      name: 'Operator', email, stages: ['preparation'],
    });
    await assert.rejects(operation.verifyOrderCreation(caller, key), PedidosOperationForbiddenError);
    assert.equal(orders.items.size, 1);
    assert.equal(journal.items.length, 1);
  });

  it('creates one authorized receipt, recovers a failed append and rechecks permissions on retries', async () => {
    const { service, operation, journal, orders } = setupOperation();
    const email = 'cashier@example.test';
    const config = await service.createOperator(BOSS, BUSINESS_ID, { name: 'Test Cashier', email, stages: ['confirmation'], canCollectCash: false });
    const caller = { email, businessId: BUSINESS_ID, role: 'operator' as const };
    const input = sampleCreateCommand({ paid: true, paidWith: 30000 });
    await assert.rejects(operation.createOrder(caller, input), PedidosOperationForbiddenError);
    assert.equal(orders.items.size, 0);
    const operatorId = config.created!.id;
    await service.updateOperator(BOSS, BUSINESS_ID, operatorId, { name: 'Test Cashier', email, stages: ['confirmation'], canCollectCash: true });
    await assert.rejects(operation.createOrder(caller, { ...input, paidWith: 1 }), InvalidPedidosDataError);
    assert.equal(orders.items.size, 0);
    const originalInsert = journal.insert.bind(journal);
    journal.insert = async () => { journal.insert = originalInsert; throw new Error('Transient receipt failure'); };
    await assert.rejects(operation.createOrder(caller, input, 'paid-create-review'), /Transient receipt failure/);
    assert.equal(orders.items.size, 0);
    assert.equal(journal.items.length, 0);
    const created = await operation.createOrder(caller, input, 'paid-create-review');
    const replay = await operation.createOrder(caller, input, 'paid-create-review');
    assert.equal(replay.id, created.id);
    assert.equal(orders.items.size, 1);
    assert.equal(journal.items.length, 1);
    const entry = journal.items[0];
    assert.equal(entry.authorizedBy, email);
    assert.equal(entry.cashCustodian, 'Test Cashier');
    assert.equal(entry.orderVersion, 1);
    assert.equal(entry.expectedAmount, created.total);
    assert.equal(entry.receivedAmount, 30000);
    assert.equal(entry.changeAmount, 5000);
    await assert.rejects(operation.createOrder(caller, { ...input, paidWith: 40000 }, 'paid-create-review'), PedidosIdempotencyConflictError);
    await service.updateOperator(BOSS, BUSINESS_ID, operatorId, { name: 'Test Cashier', email, stages: ['confirmation'], canCollectCash: false });
    await assert.rejects(operation.createOrder(caller, input, 'paid-create-review'), PedidosOperationForbiddenError);
  });
});

describe('PedidosConversationsService', () => {
  const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
  const other = { email: OTHER_BOSS, businessId: OTHER_BUSINESS_ID, role: 'admin' as const };
  const input = { channel: 'whatsapp' as const, phone: '3001234567', text: 'Hola', name: 'Cliente' };

  function setup() {
    const threads = new Map<string, Conversation>();
    const configs = new Map<string, ChannelConfigState>();
    const layouts = new Map<string, PipelineLayout>();
    const settings = new Map<string, { version: number; enabled: boolean }>();
    const repository: PedidosConversationRepository = {
      async dueAnalyses() { return []; },
      async discardAnalysis() {},
      async commitAnalysis(thread) { await this.save(thread); },
      async getAssistance(id) { return settings.get(id) ?? { version: 0, enabled: false }; },
      async saveAssistance(id, change) {
        if ((await this.getAssistance(id)).version !== change.version) throw new ConcurrentPedidosChangeError();
        const next = { ...change, version: change.version + 1 };
        settings.set(id, next);
        return next;
      },
      async getLayout(id) { return layouts.get(id) ?? null; },
      async saveLayout(id, input) {
        const result = { ...input, version: input.version + 1 };
        layouts.set(id, result);
        return result;
      },
      async list(businessId) {
        return structuredClone([...threads.values()].filter(t => t.businessId === businessId));
      },
      async find(businessId, id) {
        return (await this.list(businessId)).find(t => t.id === id) ?? null;
      },
      async findLinkedOrder(businessId, orderId) {
        return (await this.list(businessId)).find(t => t.opportunities?.some(item => item.orderId === orderId)) ?? null;
      },
      async findContact(businessId, phone, channel) {
        return (await this.list(businessId)).find(t => t.normalizedPhone === phone && (!channel || t.channel === channel)) ?? null;
      },
      async save(thread) {
        const saved = { ...thread, version: thread.version + 1 };
        threads.set(thread.id, structuredClone(saved));
        return saved;
      },
      async getConfig(businessId) {
        return configs.get(businessId) ?? structuredClone(DEFAULT_CHANNEL_CONFIG);
      },
      async updateConfig(businessId, patch) {
        const config = { ...await this.getConfig(businessId), ...patch };
        configs.set(businessId, config);
        return config;
      },
    };
    const base = setupOperation(true, repository);
    const api = new PedidosConversationsService(base.operation, repository, base.orders, {
      async get() { return null; },
    }, base.writes, base.clock);
    async function operator(stage: 'confirmation' | 'preparation' | 'dispatch') {
      const email = stage + '@example.test';
      await base.service.createOperator(BOSS, BUSINESS_ID, { name: 'Test Operator', email, stages: [stage] });
      return { ...admin, role: 'operator' as const, email };
    }
    return { ...base, api, operator, repository };
  }

  it('keeps demo channels local across legacy reads and config edits without disabling inbound replies', async () => {
    const { api, repository } = setup();
    assert.equal(DEFAULT_CHANNEL_CONFIG.whatsappConnected, false);
    assert.equal(DEFAULT_CHANNEL_CONFIG.modelName, 'local-rules');
    const legacy = { whatsappConnected: true, modelName: 'legacy-provider' };
    const settings = {
      assistantName: 'Test assistant', whatsappNumber: '+573001234567', businessHoursEnabled: false,
      welcomeMessage: 'Hello', faqs: [{ id: 'item', question: 'Hours?', answer: 'Daily' }],
    };
    await repository.updateConfig(BUSINESS_ID, { ...legacy, ...settings });
    const expected = { ...DEFAULT_CHANNEL_CONFIG, ...settings };
    assert.deepEqual((await api.list(admin)).channelConfig, expected);
    assert.deepEqual(await api.configure(admin, legacy), expected);
    assert.deepEqual(await repository.getConfig(BUSINESS_ID), expected);
    for (const channel of ['whatsapp', 'messenger', 'instagram'] as const) {
      const thread = await api.inbound(admin, { ...input, channel, text: 'Saludos desde la prueba' });
      assert.deepEqual(thread.messages.map(message => message.author), ['customer', 'bot']);
      assert.equal(thread.messages[1].authorName, settings.assistantName);
      assert.equal(thread.messages[1].traceability?.moduleTag, 'Asistente local');
    }
    await api.configure(admin, { masterAutoReply: false });
    const manual = await api.inbound(admin, { ...input, text: 'Hello again' });
    assert.equal(manual.messages.at(-1)?.author, 'customer');
  });

  it('queues only eligible new inbound messages and never applies the legacy movement before analysis', async () => {
    const { api, clock, operator } = setup();
    const rules = PIPELINE_STAGES.map(stage => ({ stage, phrase: '', threshold: 'suggest' as const }));
    const enable = { enabled: true, expectedVersion: 0, rules };
    await assert.rejects(api.setAssistance(await operator('confirmation'), enable), PedidosOperationForbiddenError);
    await assert.rejects(api.setAssistance(admin, { ...enable, rules: rules.slice(1) }), InvalidPedidosDataError);
    await api.setAssistance(admin, enable);
    let thread = await api.inbound(admin, input);
    for (let i = 0; i < 3; i++) thread = await api.inbound(admin, input);
    assert.equal(thread.automation, undefined);
    thread = await api.inbound(admin, { ...input, text: 'Ya transferí' });
    assert.equal(thread.automation?.threadVersion, thread.version);
    assert.equal(thread.opportunities![0].stage, 'initial_contact');
    const due = clock.now().getTime() + 60_000;
    assert.equal(thread.automation?.dueAt.getTime(), due);
    const read = await api.state(admin, thread.id, { action: 'markRead' });
    assert.equal(read.automation?.threadVersion, read.version);
    const pinned = await api.opportunity(admin, thread.id, {
      action: 'move', operationId: randomUUID(), expectedVersion: read.version,
      opportunityId: read.opportunities![0].id, stage: 'offer_sent',
    });
    assert.equal(pinned.automation, undefined);
  });

  it('keeps assistance opt-in, ignores private notes, and requires an explicit human decision', async () => {
    const { api, clock, operator, orders } = setup();
    const op = await operator('confirmation');
    const enable = { expectedVersion: 0, enabled: true };
    assert.deepEqual((await api.list(admin)).assistance, { version: 0, enabled: false });
    await assert.rejects(api.setAssistance(op, enable), PedidosOperationForbiddenError);
    let thread = await api.inbound(admin, input);
    const opportunityId = thread.opportunities![0].id;
    const analyze = () => api.opportunity(op, thread.id, {
      operationId: randomUUID(), expectedVersion: thread.version, opportunityId, action: 'analyze', assistanceVersion: 1,
    });
    await assert.rejects(analyze(), ConcurrentPedidosChangeError);
    await api.setAssistance(admin, enable);
    await assert.rejects(api.setAssistance(admin, enable), ConcurrentPedidosChangeError);
    assert.equal((await api.list(other)).assistance.enabled, false);
    for (let i = 0; i < 3; i++) thread = await api.inbound(admin, input);
    clock.advance(61_000);
    await assert.rejects(analyze(), InvalidPedidosDataError);
    thread = await api.inbound(admin, { ...input, text: 'Ya transferí' });
    thread = await api.message(op, thread.id, { text: 'Nota privada: confirmo', isInternalNote: true });
    clock.advance(59_000);
    await assert.rejects(analyze(), InvalidPedidosDataError);
    clock.advance(1_000);
    const stage = thread.opportunities![0].stage;
    const messages = thread.messages.length;
    thread = await analyze();
    const item = thread.opportunities![0];
    const event = item.history.at(-1)!;
    assert.equal(event.suggestion?.stage, 'payment_validation');
    assert.equal(event.suggestion?.incomingCount, 5);
    assert.ok(!JSON.stringify(event).includes('Nota privada'));
    assert.equal(item.stage, stage);
    await assert.rejects(analyze(), InvalidPedidosDataError);
    const accept = { operationId: randomUUID(), expectedVersion: thread.version, opportunityId,
      assistanceVersion: 1, action: 'acceptSuggestion' as const };
    thread = await api.opportunity(op, thread.id, accept);
    assert.equal((await api.opportunity(op, thread.id, accept)).version, thread.version);
    assert.equal(thread.opportunities![0].history.at(-1)?.reviewedId, event.operationId);
    assert.equal(thread.opportunities![0].stage, 'payment_validation');
    assert.equal(thread.opportunities![0].manual, true);
    assert.equal(thread.messages.length, messages);
    assert.equal(orders.items.size, 0);
    for (let i = 0; i < 3; i++) thread = await api.inbound(admin, input);
    clock.advance(179_000);
    await assert.rejects(analyze(), InvalidPedidosDataError);
    clock.advance(1_000);
    thread = await analyze();
    assert.equal(thread.opportunities![0].history.at(-1)?.suggestion?.confidence, 'low');
    await assert.rejects(api.opportunity(op, thread.id, { ...accept, operationId: randomUUID(),
      expectedVersion: thread.version }), InvalidPedidosDataError);
    const corrected = await api.opportunity(op, thread.id, { ...accept, operationId: randomUUID(),
      expectedVersion: thread.version, action: 'correctSuggestion', stage: 'offer_sent' });
    assert.equal(corrected.opportunities![0].stage, 'offer_sent');
  });

  it('invalidates stale suggestions after a human decision, pause or business setting change', async () => {
    const { api, clock } = setup();
    await api.setAssistance(admin, { expectedVersion: 0, enabled: true });
    let thread = await api.inbound(admin, input);
    for (let i = 0; i < 4; i++) thread = await api.inbound(admin, { ...input, text: 'Me lo llevo' });
    const opportunityId = thread.opportunities![0].id;
    clock.advance(60_000);
    const review = (action: 'analyze' | 'pauseAssistance' | 'resumeAssistance' | 'acceptSuggestion' | 'dismissSuggestion',
      version = 1, expectedVersion = thread.version) => api.opportunity(admin, thread.id, {
      action, assistanceVersion: version, operationId: randomUUID(), expectedVersion, opportunityId,
    });
    thread = await review('pauseAssistance');
    await assert.rejects(review('analyze'), ConcurrentPedidosChangeError);
    thread = await review('resumeAssistance');
    thread = await review('analyze');
    const old = thread.version;
    thread = await api.opportunity(admin, thread.id, {
      action: 'move', stage: 'offer_sent', expectedVersion: old, operationId: randomUUID(), opportunityId,
    });
    await assert.rejects(review('acceptSuggestion', 1, old), ConcurrentPedidosChangeError);
    await assert.rejects(review('acceptSuggestion'), ConcurrentPedidosChangeError);
    for (let i = 0; i < 3; i++) thread = await api.inbound(admin, { ...input, text: 'Confirmo' });
    clock.advance(180_000);
    thread = await review('analyze');
    assert.equal(thread.opportunities![0].stage, 'offer_sent');
    await api.setAssistance(admin, { expectedVersion: 1, enabled: false });
    await assert.rejects(review('acceptSuggestion'), ConcurrentPedidosChangeError);
    await api.setAssistance(admin, { expectedVersion: 2, enabled: true });
    await assert.rejects(review('acceptSuggestion', 3), ConcurrentPedidosChangeError);
    for (let i = 0; i < 3; i++) thread = await api.inbound(admin, input);
    clock.advance(180_000);
    thread = await review('analyze', 3);
    thread = await review('dismissSuggestion', 3);
    assert.equal(thread.opportunities![0].stage, 'offer_sent');
    await assert.rejects(review('acceptSuggestion', 3), ConcurrentPedidosChangeError);
  });

  it('checks both scopes, matches the full phone and never leaks appointment links into the thread', async () => {
    const { operation, writes, operator } = setup();
    const links: AppointmentLink[] = [];
    let connected = true;
    const api = new PipelineAppointmentsService(operation, {
      async openContacts(businessId) {
        assert.equal(businessId, BUSINESS_ID);
        return [{ opportunityId: 'sale', phone: '+573001234567' }, { opportunityId: 'other', phone: '+573008765432' }];
      },
      async links() { return links; },
      async setLink(key, linked) { if (linked) links.push(key); else links.splice(0); },
    }, {
      async upcomingForContacts(caller, phones) {
        assert.equal(caller.businessId, BUSINESS_ID);
        assert.ok(phones.has('3001234567') && phones.has('573001234567'));
        return connected ? [{ id: 'visit', phone: '3001234567', status: 'pending', professional: 'Ana',
          date: '2026-12-17', time: '09:30', withinWeek: true }] : null;
      },
    }, writes);
    const change = { opportunityId: 'sale', appointmentId: 'visit', linked: true };
    const op = await operator('confirmation');
    await assert.rejects(api.list(await operator('dispatch')));
    assert.equal((await api.list(admin)).appointments?.length, 1);
    await assert.rejects(api.setLink(op, { ...change, opportunityId: 'other' }), { kind: 'not-found' });
    await assert.rejects(api.setLink(op, { ...change, appointmentId: 'private' }), { kind: 'not-found' });
    const linked = await api.setLink(op, change);
    assert.equal(linked.appointments?.[0].linked, true);
    assert.ok(!JSON.stringify(linked).includes('3001234567'));
    connected = false;
    assert.deepEqual(await api.list(op), { appointments: null });
    await assert.rejects(api.setLink(op, { ...change, linked: false }), { kind: 'not-found' });
    assert.equal(links.length, 1);
    connected = true;
    assert.equal((await api.setLink(admin, { ...change, linked: false })).appointments?.[0].linked, false);
  });

  it('publishes validated layouts only for administrators and keeps stage references stable', async () => {
    const { api, operator } = setup();
    const thread = await api.inbound(admin, input);
    const op = await operator('confirmation');
    const stages = PIPELINE_STAGES.map(id => ({ id, label: id, color: '#9944ab' })).reverse();
    const publish = { expectedVersion: 0, stages };
    await assert.rejects(api.publishLayout(op, publish), PedidosOperationForbiddenError);
    for (const patch of [{ id: stages[1].id }, { label: '  CLOSÍNG ' }, { color: 'red' }]) {
      await assert.rejects(api.publishLayout(admin, {
        ...publish, stages: [{ ...stages[0], ...patch }, ...stages.slice(1)],
      }), InvalidPedidosDataError);
    }
    const layout = await api.publishLayout(admin, publish);
    assert.equal(layout.version, 1);
    assert.deepEqual((await api.list(op)).layout, layout);
    assert.equal((await api.list(other)).layout, null);
    const estimated = await api.opportunity(op, thread.id, {
      action: 'estimate', operationId: randomUUID(), opportunityId: thread.opportunities![0].id,
      expectedVersion: thread.version, estimate: 0,
    });
    const item = estimated.opportunities![0];
    assert.equal(item.stage, thread.opportunities![0].stage);
    assert.equal(item.history.at(-1)?.after.estimate, 0);
    const cleared = await api.opportunity(op, thread.id, {
      action: 'estimate', operationId: randomUUID(), opportunityId: item.id, expectedVersion: estimated.version, estimate: null,
    });
    assert.equal(cleared.opportunities![0].estimate, undefined);
    assert.equal(cleared.opportunities![0].history.at(-1)?.before?.estimate, 0);
  });

  it('shares a thread with confirmation operators, keeps notes private and persists the lifecycle and overrides', async () => {
    const { api, operator, access } = setup();
    const op = await operator('confirmation');
    assert.deepEqual((await api.list(op)).conversations, []);
    await api.configure(admin, { businessHoursEnabled: false });
    const thread = await api.inbound(admin, input);
    const { id } = thread;
    assert.deepEqual(thread.messages.map(m => m.author), ['customer', 'bot']);
    const taken = await api.state(op, id, { action: 'takeOver' });
    assert.equal(taken.assignedOperatorName, 'Test Operator');
    await api.message(op, id, { text: 'Respuesta' });
    const note = await api.message(op, id, { text: 'Privada', isInternalNote: true });
    assert.equal(note.messages.at(-1)?.isInternalNote, true);
    await api.state(op, id, { action: 'close' });
    assert.equal((await api.state(op, id, { action: 'reopen' })).status, 'attended');
    await api.state(op, id, { action: 'saveContactNotes', notes: ' VIP ' });
    await api.state(op, id, { action: 'pipelineOverride', pipelineOverride: { stage: 'closing', autoSnapshot: 'initial_contact' } });
    await api.state(op, id, { action: 'crmStageOverride', crmStageOverride: 'customer' });
    const updated = await api.inbound(op, { ...input, phone: '+57 300 123 4567' });
    assert.equal(updated.id, id);
    assert.equal(updated.messages.length, 5);
    assert.equal(updated.contact.notes, 'VIP');
    assert.equal(updated.pipelineOverride?.stage, 'closing');
    assert.equal(updated.crmStageOverride, 'customer');
    assert.deepEqual(updated.events.map(e => e.kind), ['taken', 'closed', 'reopened']);
    assert.equal((await api.list(admin)).conversations.length, 1);
    await assert.rejects(api.configure(op, { masterAutoReply: false }), PedidosOperationForbiddenError);
    await assert.rejects(api.state(op, id, { action: 'assign', operatorId: 'foreign' }), InvalidPedidosDataError);
    access.revokedOperators.add(BUSINESS_ID + ':' + op.email);
    await assert.rejects(api.list(op), PedidosOperationForbiddenError);
    await assert.rejects(api.message(op, id, { text: 'No' }), PedidosOperationForbiddenError);
  });

  it('denies all operations without confirmation and checks business/module status', async () => {
    const { api, operator, directory } = setup();
    for (const stage of ['preparation', 'dispatch'] as const) {
      const op = await operator(stage);
      await assert.rejects(api.list(op), PedidosOperationForbiddenError);
      await assert.rejects(api.inbound(op, input), PedidosOperationForbiddenError);
      await assert.rejects(api.message(op, 'id', input), PedidosOperationForbiddenError);
      await assert.rejects(api.state(op, 'id', { action: 'close' }), PedidosOperationForbiddenError);
      await assert.rejects(api.receipt(op, { orderId: 'id' }), PedidosOperationForbiddenError);
      await assert.rejects(api.orderEvent(op, { orderId: 'id', eventType: 'paid' }), PedidosOperationForbiddenError);
      await assert.rejects(api.configure(op, { assistantName: 'x' }), PedidosOperationForbiddenError);
    }
    await assert.rejects(api.list({ ...admin, businessId: OTHER_BUSINESS_ID }), PedidosOperationForbiddenError);
    directory.set(aBusiness({ status: 'paused' }));
    await assert.rejects(api.list(admin), PedidosBusinessNotFoundError);
    directory.set(aBusiness({ modules: [] }));
    await assert.rejects(api.inbound(admin, input), PedidosNotEnabledError);
  });

  it('retains manual stages across messages and chat closure, protects plans, and audits separate sales cycles', async () => {
    const { api, operator } = setup();
    const op = await operator('confirmation');
    const arrival = { ...input, operationId: randomUUID() };
    const thread = await api.inbound(admin, arrival);
    assert.equal((await api.inbound(admin, arrival)).version, thread.version);
    await assert.rejects(api.inbound(admin, { ...arrival, text: 'changed' }), PedidosIdempotencyConflictError);
    const opportunityId = thread.opportunities![0].id;
    const move = {
      action: 'move' as const, opportunityId, operationId: randomUUID(),
      expectedVersion: thread.version, stage: 'offer_sent' as const,
    };
    await assert.rejects(api.opportunity(op, thread.id, { ...move, reason: 'unexpected' }), InvalidPedidosDataError);
    const moved = await api.opportunity(op, thread.id, move);
    assert.equal((await api.opportunity(op, thread.id, move)).version, moved.version);
    await assert.rejects(api.opportunity(op, thread.id, { ...move, stage: 'closing' }), PedidosIdempotencyConflictError);
    await assert.rejects(api.opportunity(op, thread.id, { ...move, operationId: randomUUID() }), { code: 'concurrent-change' });
    await assert.rejects(api.opportunity(await operator('dispatch'), thread.id, move), PedidosOperationForbiddenError);
    await assert.rejects(api.opportunity(other, thread.id, move), ConversationNotFoundError);
    await api.inbound(admin, { ...input, text: 'Ya pagué' });
    const closed = await api.state(admin, thread.id, { action: 'close' });
    assert.equal(closed.opportunities![0].outcome, 'open');
    assert.equal(closed.opportunities![0].stage, 'offer_sent');
    assert.equal(closed.opportunities![0].suggestedStage, 'closing');
    assert.ok(closed.opportunities![0].history[0].reason);
    const plan = {
      action: 'plan' as const, operationId: randomUUID(), opportunityId,
      expectedVersion: closed.version, task: 'Call', dueAt: '2026-12-18T12:00:00Z', ownerId: 'admin',
    };
    await assert.rejects(api.opportunity(op, thread.id, { ...plan, ownerId: 'foreign' }), InvalidPedidosDataError);
    const planned = await api.opportunity(op, thread.id, plan);
    const rescheduled = await api.opportunity(op, thread.id, {
      ...plan, operationId: randomUUID(), expectedVersion: planned.version, dueAt: '2026-12-19T12:00:00Z',
    });
    const history = rescheduled.opportunities![0].history;
    assert.equal(history.at(-1)?.before?.nextAction?.dueAt.getTime(), Date.parse(plan.dueAt));
    assert.equal(history.at(-1)?.after.owner?.id, 'admin');
    const loss = { action: 'lost' as const, operationId: randomUUID(), opportunityId, expectedVersion: rescheduled.version };
    await assert.rejects(api.opportunity(op, thread.id, loss), InvalidPedidosDataError);
    const lost = await api.opportunity(op, thread.id, { ...loss, reason: 'Too expensive' });
    assert.equal(lost.opportunities![0].nextAction, null);
    await assert.rejects(api.opportunity(op, thread.id, {
      ...loss, operationId: randomUUID(), expectedVersion: lost.version, action: 'correct', reason: 'Mistake',
    }), PedidosOperationForbiddenError);
    const reopened = await api.inbound(admin, input);
    assert.equal(reopened.opportunities!.length, 1);
    const second = await api.opportunity(admin, thread.id, {
      action: 'open', operationId: randomUUID(), expectedVersion: reopened.version,
    });
    assert.equal(second.opportunities![0].outcome, 'lost');
    assert.equal(second.opportunities![1].stage, 'initial_contact');
    await assert.rejects(api.opportunity(op, thread.id, {
      action: 'open', operationId: randomUUID(), expectedVersion: second.version,
    }), { code: 'concurrent-change' });
  });

  it('preserves cents for each distinct order linked to an open opportunity', async () => {
    const { api, operation } = setup();
    for (const phone of ['3001234567', '3001234568']) {
      const order = await operation.createOrder(admin, sampleCreateCommand({
        customerPhone: phone, modality: 'pickup', address: undefined, shippingFee: 0,
        items: [{ name: 'Latte', quantity: 3, unitPrice: 10000.1 }],
      }));
      const thread = await api.inbound(admin, { ...input, phone });
      await api.opportunity(admin, thread.id, {
        action: 'link', operationId: randomUUID(), opportunityId: thread.opportunities![0].id,
        orderId: order.id, expectedVersion: thread.version,
      });
    }
    const { orders } = await operation.listWorkspace(admin);
    const { conversations } = await api.list(admin);
    const ids = conversations.flatMap(thread => thread.opportunities!.map(sale => sale.orderId));
    assert.equal(new Set(ids).size, 2);
    const amounts = ids.map(id => orders.find(order => order.id === id)!.total);
    assert.deepEqual(amounts, [30000.3, 30000.3]);
    assert.equal(amounts[0] + amounts[1], 60000.6);
  });

  it('uses whole pesos or two decimal places in notifications and assistant replies', async () => {
    const { api, operation } = setup();
    const order = await operation.createOrder(admin, sampleCreateCommand());
    const thread = await api.inbound(admin, { ...input, phone: order.customerPhone });
    for (const [total, expected] of [
      [30000.75, '$ 30.000,75'], [30000.300000000003, '$ 30.000,30'], [30000, '$ 30.000'],
    ] as const) {
      const linked = { ...order, total };
      const notify = (event: 'confirmed' | 'paid') => formatOrderNotificationMessage(event, linked, 'Tienda', 'food');
      assert.ok(notify('confirmed').includes('por ' + expected + '.'));
      assert.ok(notify('paid').includes('de ' + expected + ' para'));
      const reply = generateLocalBotReply('Estado del pedido', thread, [linked], [], DEFAULT_CHANNEL_CONFIG);
      assert.ok(reply.text.includes('(' + expected + ')'));
      assert.ok(reply.text.endsWith('pendiente de ' + expected + '.'));
    }
  });

  it('routes receipts and events to the source thread and replays a repeated operation only once', async () => {
    const { api, operation, orders } = setup();
    const first = await api.inbound(admin, input);
    const source = await api.inbound(admin, { ...input, channel: 'instagram' });
    const create = sampleCreateCommand({ conversationId: source.id, customerPhone: '+57 300 123 4567' });
    await assert.rejects(operation.createOrder(other, create), InvalidPedidosDataError);
    await assert.rejects(operation.createOrder(admin, { ...create, customerPhone: '+1 3001234567' }), InvalidPedidosDataError);
    assert.equal(orders.items.size, 0);
    const order = await operation.createOrder(admin, create);
    const event = { orderId: order.id, eventType: 'advanced' as const };
    const sent = await api.orderEvent(admin, event);
    assert.equal(sent.id, source.id);
    assert.equal((await api.orderEvent(admin, event)).version, sent.version);
    await assert.rejects(api.receipt(admin, { orderId: order.id, conversationId: first.id }), ConversationNotFoundError);
    const request = { orderId: order.id, text: 'Resumen' };
    const receipt = await api.receipt(admin, request);
    assert.equal(receipt.id, source.id);
    assert.equal((await api.receipt(admin, request)).version, receipt.version);
    assert.equal(receipt.opportunities![0].orderId, undefined);
    const independent = await operation.createOrder(admin, { ...create, conversationId: undefined });
    await api.opportunity(admin, source.id, {
      action: 'link', operationId: randomUUID(), opportunityId: receipt.opportunities![0].id,
      orderId: independent.id, expectedVersion: receipt.version,
    });
    assert.equal((await api.orderEvent(admin, { ...event, orderId: independent.id })).id, source.id);
  });

  it('requires an explicitly linked, paid order for the same customer and never records payment itself', async () => {
    const { api, operation } = setup();
    const order = await operation.createOrder(admin, sampleCreateCommand());
    const thread = await api.inbound(admin, { ...input, phone: order.customerPhone });
    const unrelated = await api.inbound(admin, input);
    const link = {
      action: 'link' as const, operationId: randomUUID(), opportunityId: thread.opportunities![0].id,
      orderId: order.id, expectedVersion: thread.version,
    };
    await assert.rejects(api.opportunity(admin, unrelated.id, { ...link, opportunityId: unrelated.opportunities![0].id }),
      PedidosOrderNotFoundError);
    const linked = await api.opportunity(admin, thread.id, link);
    const win = {
      action: 'won' as const, operationId: randomUUID(), opportunityId: link.opportunityId, expectedVersion: linked.version,
    };
    await assert.rejects(api.opportunity(admin, thread.id, win), InvalidPedidosDataError);
    await operation.recordPayment(admin, order.id, { expectedVersion: order.version, paid: true, receivedAmount: order.total });
    const won = await api.opportunity(admin, thread.id, win);
    assert.equal(won.opportunities![0].outcome, 'won');
    assert.equal(won.status, linked.status);
    assert.equal(won.opportunities![0].history.at(-1)?.actor.id, 'admin');
  });

  it('serializes simultaneous inbound messages and separates businesses, channels and orders', async () => {
    const { api, operation, operator } = setup();
    const op = await operator('confirmation');
    await api.configure(admin, { masterAutoReply: false });
    const [first, second] = await Promise.all([api.inbound(op, input), api.inbound(admin, input)]);
    assert.equal(first.id, second.id);
    assert.equal(second.messages.length, 2);
    assert.notEqual((await api.inbound(op, { ...input, channel: 'instagram' })).id, first.id);
    assert.deepEqual((await api.list(other)).conversations, []);
    await assert.rejects(api.message(other, first.id, input), ConversationNotFoundError);
    const order = await operation.createOrder(admin, sampleCreateCommand());
    await assert.rejects(api.receipt(other, { orderId: order.id }), PedidosOrderNotFoundError);
    await assert.rejects(api.receipt(admin, { orderId: order.id, conversationId: first.id }), ConversationNotFoundError);
    const receipt = await api.receipt(op, { orderId: order.id, text: 'Resumen' });
    assert.equal(receipt.events[0].kind, 'order_linked');
    await operation.transitionOrder(admin, order.id, { expectedVersion: 1, toStage: 'confirmed' });
    const event = await api.orderEvent(op, { orderId: order.id, eventType: 'confirmed' });
    assert.equal(event.id, receipt.id);
    assert.equal(event.messages.at(-1)?.orderId, order.id);
    assert.match(event.messages.at(-1)!.text, /confirmamos/);
  });

  it('offers only enabled business payment methods on WhatsApp and Messenger (CV-09)', async () => {
    const { api, service } = setup();
    await service.updatePayments(BOSS, BUSINESS_ID, {
      methods: ['cash_on_delivery'],
      requireTransferReceipt: false,
      requirePrepaymentBeforePrep: false,
      confirmationExpiryAction: 'alert_only',
      cancellationLimit: 'before_dispatch',
    });
    await service.complete(BOSS, BUSINESS_ID);

    // Also simulate a legacy persisted config containing the old hardcoded payment copy
    await api.configure(admin, {
      faqs: [
        ...DEFAULT_CHANNEL_CONFIG.faqs.filter((f) => f.id !== 'faq-pagos'),
        {
          id: 'faq-pagos',
          question: '¿Qué medios de pago aceptan?',
          answer: 'Aceptamos transferencia Bancolombia, Nequi, Daviplata, tarjeta de crédito/débito, link de pago y efectivo contra entrega.',
        },
      ],
      templates: [
        ...DEFAULT_CHANNEL_CONFIG.templates.filter((t) => t.key !== 'payment'),
        {
          id: 'tpl-payment',
          key: 'payment',
          label: 'Medios de pago',
          text: 'Puedes pagar por transferencia Bancolombia, Nequi, Daviplata, tarjeta de crédito/débito o efectivo contra entrega. Si ya transferiste, envíanos el comprobante por aquí.',
        },
      ],
    });

    const forbidden = /(bancolombia|nequi|daviplata|tarjeta|link de pago|enlace de pago)/i;
    for (const channel of ['whatsapp', 'messenger'] as const) {
      const faqThread = await api.inbound(admin, {
        ...input,
        channel,
        phone: channel === 'whatsapp' ? '3007771111' : '3007772222',
        text: '¿Qué medios de pago aceptan?',
      });
      const faqReply = faqThread.messages.at(-1)!.text;
      assert.match(faqReply, /efectivo contra entrega/i);
      assert.doesNotMatch(faqReply, forbidden);

      const intentThread = await api.inbound(admin, {
        ...input,
        channel,
        phone: channel === 'whatsapp' ? '3007773333' : '3007774444',
        text: '¿Puedo pagar por Nequi o tarjeta?',
      });
      const intentReply = intentThread.messages.at(-1)!.text;
      assert.match(intentReply, /efectivo contra entrega/i);
      assert.doesNotMatch(intentReply, forbidden);
    }

    // Enabling bank_transfer adds transferencia bancaria while still omitting tarjeta/enlace
    await service.updatePayments(BOSS, BUSINESS_ID, {
      methods: ['cash_on_delivery', 'bank_transfer'],
      requireTransferReceipt: false,
      requirePrepaymentBeforePrep: false,
      confirmationExpiryAction: 'alert_only',
      cancellationLimit: 'before_dispatch',
    });
    await service.complete(BOSS, BUSINESS_ID);
    const updatedThread = await api.inbound(admin, {
      ...input,
      channel: 'whatsapp',
      phone: '3007775555',
      text: '¿Cómo puedo pagar?',
    });
    const updatedReply = updatedThread.messages.at(-1)!.text;
    assert.match(updatedReply, /efectivo contra entrega y transferencia bancaria/i);
    assert.doesNotMatch(updatedReply, /(bancolombia|nequi|daviplata|tarjeta|enlace de pago)/i);
  });
});

describe('PedidosPickupsService', () => {
  const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
  const other = { email: OTHER_BOSS, businessId: OTHER_BUSINESS_ID, role: 'admin' as const };

  function setupPickups() {
    const base = setupOperation();
    const pickups: Pickup[] = [];
    const schedules: RecurringPickup[] = [];
    const requests = new Map<string, Pickup>();
    const repository: PedidosPickupRepository = {
      async list(businessId) {
        return {
          pickups: pickups.filter(p => p.businessId === businessId),
          schedules: schedules.filter(s => s.businessId === businessId),
        };
      },
      async nextCode(businessId) {
        return `REC-${String((await this.list(businessId)).pickups.length + 1).padStart(3, '0')}`;
      },
      async replay(businessId, request) {
        return requests.get(businessId + request.key) ?? null;
      },
      async insert(pickup, request) {
        pickups.push(pickup);
        if (request) requests.set(pickup.businessId + request.key, pickup);
        return pickup;
      },
      async findById(businessId, id) {
        return pickups.find(p => p.businessId === businessId && p.id === id) ?? null;
      },
      async updateStatus(current, next) {
        const index = pickups.indexOf(current);
        if (index < 0) return null;
        pickups[index] = next;
        return next;
      },
      async insertSchedule(schedule) {
        schedules.push(schedule);
        return schedule;
      },
      async updateSchedule(businessId, id, update) {
        const schedule = schedules.find(s => s.businessId === businessId && s.id === id);
        return schedule ? Object.assign(schedule, update) : null;
      },
    };
    return { ...base, api: new PedidosPickupsService(base.operation, repository, base.writes, base.clock) };
  }

  it('shares persisted state with dispatch, serializes codes and keeps paused schedules paused on edit', async () => {
    const { api, service } = setupPickups();
    const dispatch = { ...admin, role: 'operator' as const, email: 'dispatch@example.test' };
    await service.createOperator(BOSS, BUSINESS_ID, { name: 'Dispatch', email: dispatch.email, stages: ['dispatch'] });
    assert.deepEqual(await api.list(admin), { pickups: [], schedules: [] });
    const values = await Promise.all([
      api.create(admin, pickupInput, 'pickup-01'),
      api.create(admin, pickupInput, 'pickup-01'),
      api.create(dispatch, pickupInput),
      api.create(other, pickupInput),
    ]);
    assert.deepEqual(values.map(p => p.code), ['REC-001', 'REC-001', 'REC-002', 'REC-001']);
    assert.equal(values[2].createdBy, dispatch.email);
    assert.equal((await api.list(dispatch)).pickups.length, 2);
    const { id } = await api.saveSchedule(dispatch, scheduleInput);
    assert.equal((await api.setActive(admin, id, false)).enabled, false);
    const edited = await api.saveSchedule(dispatch, { ...scheduleInput, packages: 9 }, id);
    assert.equal(edited.enabled, false);
    assert.equal(edited.updatedBy, dispatch.email);
    assert.equal((await api.list(admin)).schedules[0].packages, 9);
    assert.equal((await api.setActive(dispatch, id, true)).enabled, true);
    await assert.rejects(api.saveSchedule(other, scheduleInput, id), PickupScheduleNotFoundError);
    await assert.rejects(api.setActive(other, id, false), PickupScheduleNotFoundError);
    assert.equal((await api.list(other)).schedules.length, 0);
  });

  it('tracks the active status note and actor, isolates businesses and protects completed pickups', async () => {
    const { api, service, clock } = setupPickups();
    const dispatch = { ...admin, role: 'operator' as const, email: 'dispatch@example.test' };
    await service.createOperator(BOSS, BUSINESS_ID, { name: 'Dispatch', email: dispatch.email, stages: ['dispatch'] });
    const pickup = await api.create(admin, pickupInput);
    const { id } = pickup;
    await assert.rejects(api.updateStatus(other, id, 'assigned'), PickupNotFoundError);
    await assert.rejects(api.updateStatus(admin, 'missing', 'incident'), PickupNotFoundError);
    await assert.rejects(api.updateStatus(admin, id, 'scheduled'), InvalidPickupTransitionError);
    await assert.rejects(api.updateStatus(admin, id, 'incident', 'x'.repeat(301)), InvalidPedidosDataError);
    const assigned = await api.updateStatus(dispatch, id, 'assigned');
    assert.equal(assigned.updatedBy, dispatch.email);
    assert.equal(pickup.status, 'scheduled');
    await assert.rejects(api.updateStatus(admin, id, 'scheduled'), InvalidPickupTransitionError);
    clock.advance(1000);
    const incident = await api.updateStatus(dispatch, id, 'incident', '  No vehicle  ');
    assert.equal(incident.statusNote, 'No vehicle');
    assert.deepEqual(incident.updatedAt, clock.now());
    const scheduled = await api.updateStatus(admin, id, 'scheduled');
    assert.equal(scheduled.statusNote, undefined);
    await api.updateStatus(admin, id, 'incident');
    await api.updateStatus(dispatch, id, 'assigned');
    const closed = await api.updateStatus(admin, id, 'completed', 'Collected');
    assert.equal(closed.statusNote, 'Collected');
    assert.equal(closed.updatedBy, BOSS);
    for (const status of ['scheduled', 'assigned', 'incident', 'completed'] as const) {
      await assert.rejects(api.updateStatus(dispatch, id, status), InvalidPickupTransitionError);
    }
    assert.deepEqual((await api.list(dispatch)).pickups, [closed]);
  });

  it('allows direct completion from scheduled or incident and rejects concurrent reopening', async () => {
    const { api } = setupPickups();
    for (const start of ['scheduled', 'incident'] as const) {
      const { id } = await api.create(admin, pickupInput);
      if (start === 'incident') await api.updateStatus(admin, id, start, 'Delayed');
      const closing = api.updateStatus(admin, id, 'completed');
      const reopening = api.updateStatus(admin, id, 'assigned');
      await assert.rejects(reopening, InvalidPickupTransitionError);
      const closed = await closing;
      assert.equal(closed.status, 'completed');
      assert.equal(closed.statusNote, undefined);
    }
  });

  it('checks business, live module and dispatch permission on every route', async () => {
    const { api, directory, service } = setupPickups();
    for (const stage of ['confirmation', 'preparation'] as const) {
      const op = { ...admin, role: 'operator' as const, email: stage + '@example.test' };
      await service.createOperator(BOSS, BUSINESS_ID, { name: 'Test Operator', email: op.email, stages: [stage] });
      await assert.rejects(api.list(op), PedidosOperationForbiddenError);
      await assert.rejects(api.create(op, pickupInput), PedidosOperationForbiddenError);
      await assert.rejects(api.updateStatus(op, 'id', 'completed'), PedidosOperationForbiddenError);
      await assert.rejects(api.saveSchedule(op, scheduleInput), PedidosOperationForbiddenError);
      await assert.rejects(api.saveSchedule(op, scheduleInput, 'id'), PedidosOperationForbiddenError);
      await assert.rejects(api.setActive(op, 'id', false), PedidosOperationForbiddenError);
    }
    await assert.rejects(api.list({ ...admin, businessId: OTHER_BUSINESS_ID }), PedidosOperationForbiddenError);
    directory.set(aBusiness({ status: 'paused' }));
    await assert.rejects(api.list(admin), PedidosBusinessNotFoundError);
    directory.set(aBusiness({ modules: [] }));
    await assert.rejects(api.create(admin, pickupInput), PedidosNotEnabledError);
  });
});
