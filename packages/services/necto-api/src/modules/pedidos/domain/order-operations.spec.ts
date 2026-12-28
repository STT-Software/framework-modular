import { openOrderIncident, resolveOrderIncident } from './order-incidents';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  InvalidOrderTransitionError,
  InvalidPedidosDataError,
  PedidosOperationForbiddenError,
  PedidosOutOfHoursError,
} from './errors';
import type { OrderActor } from './order';
import {
  activateDueScheduledOrder,
  cancelExpiredConfirmation,
  cancelOrder,
  closeOrderDelivery,
  computeOrderTotals,
  createOrder,
  mapConfigPaymentMethodsToOrderMethods,
  normalizePhoneDigits,
  recordOrderDeliveryFailure,
  recordOrderPayment,
  scheduleOrActivateOrder,
  transitionOrderStage,
  updateOrderLogistics,
  type CreateOrderContext,
  type CreateOrderInput,
  type OrderCreationPolicy,
} from './order-operations';

const NOW = new Date('2026-06-10T15:00:00.000Z');
const FUTURE = new Date('2026-06-11T15:00:00.000Z');
const PAST = new Date('2026-06-10T14:59:00.000Z');

const ADMIN: OrderActor = {
  name: 'Ana Admin',
  email: 'ana@cafecentral.co',
  role: 'admin',
  stages: ['confirmation', 'preparation', 'dispatch'],
  canCollectCash: true,
};

const CONFIRMER: OrderActor = {
  id: 'op-conf',
  name: 'Carlos Confirm',
  email: 'carlos@cafecentral.co',
  role: 'operator',
  stages: ['confirmation'],
  canCollectCash: true,
};

const PREPARER: OrderActor = {
  id: 'op-prep',
  name: 'Sofia Prep',
  email: 'sofia@cafecentral.co',
  role: 'operator',
  stages: ['preparation'],
  canCollectCash: false,
};

const DISPATCHER: OrderActor = {
  id: 'op-disp',
  name: 'Diego Dispatch',
  email: 'diego@cafecentral.co',
  role: 'operator',
  stages: ['dispatch'],
  canCollectCash: true,
};

const NO_CASH_DISPATCHER: OrderActor = {
  id: 'op-disp-nocash',
  name: 'Luis NoCash',
  email: 'luis@cafecentral.co',
  role: 'operator',
  stages: ['dispatch'],
  canCollectCash: false,
};

const NO_CASH_CONFIRMER: OrderActor = {
  id: 'op-conf-nocash',
  name: 'Marta NoCash',
  email: 'marta@cafecentral.co',
  role: 'operator',
  stages: ['confirmation'],
  canCollectCash: false,
};

function makeContext(overrides: Partial<CreateOrderContext> = {}): CreateOrderContext {
  return {
    businessId: 'biz-1',
    code: 'P-001',
    configVersion: 3,
    currency: 'COP',
    actor: ADMIN,
    ...overrides,
  };
}

function makeOrderInput(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customerName: 'Laura Perez',
    customerPhone: '+57 300 555-0199',
    items: [
      { name: 'Latte', quantity: 2, unitPrice: 12000 },
      { name: 'Croissant', quantity: 1, unitPrice: 8000 },
    ],
    extraCharges: [{ label: 'Packaging', amount: 2000 }],
    shippingFee: 6000,
    modality: 'delivery',
    address: { street: 'Calle 10 # 20-30', neighborhood: 'Centro', city: 'Bogota' },
    paymentMethod: 'cod',
    ...overrides,
  };
}

describe('Pedidos order domain operations', () => {
  const workflow = {
    mode: 'automatic', riskThresholdActive: true, maxShippingCostRisk: 6000, requireTransferReceipt: true,
    confirmationMinutes: 5, expiryAction: 'auto_cancel', preparationMinutes: 30, urgencyThresholdMinutes: 10,
  } as const;
  const policy: OrderCreationPolicy = {
    workflow, modalities: ['delivery', 'pickup'], allowedPaymentMethods: ['cod', 'transfer'],
    shippingPricingMode: 'free_from', flatShippingFee: 6000, freeShippingThreshold: 50000,
    minimumOrderActive: false, minimumOrderAmount: 0, outOfHoursPolicy: 'reject',
    outOfHoursAutoReply: false, outOfHoursMessage: '', openNow: true,
  };

  it('auto-confirms at the freight limit, requires manual review above it and uses the actual fee', () => {
    const context = makeContext({ policy });
    const normal = createOrder(context, makeOrderInput(), NOW);
    assert.equal(normal.stage, 'confirmed');
    assert.equal(normal.statusHistory.at(-1)?.actorId, 'scheduler');
    const high = createOrder(context, makeOrderInput({ shippingFee: 6000.01, confirmOnCreate: true }), NOW);
    assert.equal(high.stage, 'new');
    assert.equal(high.workflow?.highFreight, true);
    assert.equal(high.workflow?.dueAt, null);
    assert.equal(transitionOrderStage(high, 'confirmed', CONFIRMER, NOW).stage, 'confirmed');
    const free = createOrder(context, makeOrderInput({ shippingFee: 6100, items: [
      { name: 'Coffee', quantity: 1, unitPrice: 50000 },
    ] }), NOW);
    assert.equal(free.stage, 'confirmed');
    assert.equal(free.shippingFee, 0);
  });

  it('requires a recorded receipt for transfer confirmation without collecting a payment', () => {
    const order = createOrder(makeContext({ policy }), makeOrderInput({ paymentMethod: 'transfer', confirmOnCreate: true }), NOW);
    assert.equal(order.stage, 'new');
    assert.throws(() => transitionOrderStage(order, 'confirmed', CONFIRMER, NOW, '  '), InvalidPedidosDataError);
    const reviewed = transitionOrderStage(order, 'confirmed', CONFIRMER, NOW, ' REF-01 ');
    assert.equal(reviewed.statusHistory.at(-1)?.note, 'REF-01');
    assert.equal(reviewed.paid, false);
    assert.throws(() => transitionOrderStage(reviewed, 'preparing', PREPARER, NOW, undefined, undefined,
      { requirePrepaymentBeforePrep: true }), InvalidOrderTransitionError);
  });

  it('checks the current payment method when confirming an order', () => {
    const manual = { ...policy, workflow: { ...workflow, mode: 'manual' as const } };
    const order = createOrder(makeContext({ policy: manual }), makeOrderInput(), NOW);
    const { order: changed } = recordOrderPayment(order, { paid: true, paymentMethod: 'transfer' }, ADMIN, 'COB-01', NOW);
    assert.throws(() => transitionOrderStage(changed, 'confirmed', ADMIN, NOW), InvalidPedidosDataError);
    assert.equal(transitionOrderStage(changed, 'confirmed', ADMIN, NOW, 'REF-2').stage, 'confirmed');
  });

  it('waits for activation and applies the same rules to manual and timed activation', () => {
    const scheduled = createOrder(makeContext({ policy }), makeOrderInput({ scheduledFor: FUTURE, confirmOnCreate: true }), NOW);
    assert.equal(scheduled.stage, 'new');
    assert.equal(scheduled.workflow?.dueAt, null);
    assert.throws(() => transitionOrderStage(scheduled, 'confirmed', ADMIN, NOW), InvalidOrderTransitionError);
    assert.equal(activateDueScheduledOrder(scheduled, FUTURE)?.stage, 'confirmed');
    assert.equal(scheduleOrActivateOrder(scheduled, null, CONFIRMER, NOW).stage, 'confirmed');
    const manual = createOrder(makeContext({ policy: { ...policy, workflow: { ...workflow, mode: 'manual' } } }),
      makeOrderInput({ scheduledFor: FUTURE, paid: true }), NOW);
    const active = activateDueScheduledOrder(manual, FUTURE)!;
    const deadline = new Date(FUTURE.getTime() + 300_000);
    assert.deepEqual(active.workflow?.dueAt, deadline);
    assert.equal(cancelExpiredConfirmation(active, FUTURE), null);
    assert.throws(() => transitionOrderStage(active, 'confirmed', ADMIN, deadline), InvalidOrderTransitionError);
    assert.throws(() => scheduleOrActivateOrder(active, null, ADMIN, deadline), InvalidOrderTransitionError);
    assert.throws(() => recordOrderPayment(active, { paid: false, note: 'Wrong order' }, ADMIN, 'COB-1', deadline), InvalidOrderTransitionError);
    const cancelled = cancelExpiredConfirmation(active, deadline)!;
    assert.equal(cancelled.cancellation?.refundStatus, 'pending');
    assert.equal(cancelled.paid, true);
    assert.equal(cancelExpiredConfirmation(cancelled, deadline), null);
  });

  it('keeps alert-only and agent orders open for human confirmation', () => {
    const context = makeContext({ policy: { ...policy, workflow: { ...workflow, mode: 'agent', expiryAction: 'alert_only' } } });
    const pending = createOrder(context, makeOrderInput(), NOW);
    assert.equal(pending.stage, 'new');
    assert.equal(cancelExpiredConfirmation(pending, FUTURE), null);
    assert.equal(transitionOrderStage(pending, 'confirmed', CONFIRMER, FUTURE).stage, 'confirmed');
  });

  it('normalizes phone digits and computes totals with modality-aware shipping', () => {
    assert.equal(normalizePhoneDigits('+57 (300) 555-0199'), '573005550199');

    const delivery = computeOrderTotals(
      [
        { quantity: 2, unitPrice: 12000 },
        { quantity: 1, unitPrice: 8000 },
      ],
      [{ amount: 2000 }],
      'delivery',
      6000,
    );
    assert.deepEqual(delivery, { subtotal: 32000, extrasTotal: 2000, shippingFee: 6000, total: 40000 });

    const pickup = computeOrderTotals([{ quantity: 2, unitPrice: 12000 }], [], 'pickup', 6000);
    assert.deepEqual(pickup, { subtotal: 24000, extrasTotal: 0, shippingFee: 0, total: 24000 });

    const discounted = computeOrderTotals([{ quantity: 1, unitPrice: 5000 }], [{ amount: -10000 }], 'on_site', 4000);
    assert.deepEqual(discounted, { subtotal: 5000, extrasTotal: -10000, shippingFee: 0, total: 0 });
  });

  it('rounds unit prices, charges and shipping before calculating and saving totals', () => {
    const order = createOrder(makeContext(), makeOrderInput({
      items: [{ name: 'Coffee', quantity: 3, unitPrice: 1.005 }],
      extraCharges: [{ label: 'Discount', amount: -0.015 }],
      shippingFee: 0.005,
      paid: true,
      paidWith: 3.0199999999999996,
    }), NOW);
    assert.equal(order.items[0].unitPrice, 1.01);
    assert.equal(order.extraCharges[0].amount, -0.02);
    assert.equal(order.shippingFee, 0.01);
    assert.equal(order.subtotal, 3.03);
    assert.equal(order.total, 3.02);
    assert.equal(order.paidWith, 3.02);
  });

  it('validates createOrder fields and applies confirmOnCreate only when allowed and unscheduled', () => {
    assert.throws(
      () =>
        createOrder(
          makeContext(),
          makeOrderInput({
            customerName: 'A',
            customerPhone: '123',
            address: { street: '   ' },
            items: [{ name: '', quantity: 0, unitPrice: -1 }],
            scheduledFor: PAST,
          }),
          NOW,
        ),
      (error: unknown) => {
        assert.ok(error instanceof InvalidPedidosDataError);
        assert.ok(error.fields.customerName);
        assert.ok(error.fields.customerPhone);
        assert.ok(error.fields['address.street']);
        assert.ok(error.fields['items.0.name']);
        assert.ok(error.fields['items.0.quantity']);
        assert.ok(error.fields['items.0.unitPrice']);
        assert.ok(error.fields.scheduledFor);
        return true;
      },
    );

    const autoConfirmed = createOrder(makeContext({ actor: CONFIRMER }), makeOrderInput({ confirmOnCreate: true }), NOW);
    assert.equal(autoConfirmed.stage, 'confirmed');
    assert.equal(autoConfirmed.statusHistory.length, 2);
    assert.equal(autoConfirmed.total, 40000);

    assert.throws(
      () => createOrder(makeContext({ actor: PREPARER }), makeOrderInput({ confirmOnCreate: true }), NOW),
      PedidosOperationForbiddenError,
    );

    const scheduledNotConfirmed = createOrder(
      makeContext({ actor: ADMIN }),
      makeOrderInput({ confirmOnCreate: true, scheduledFor: FUTURE }),
      NOW,
    );
    assert.equal(scheduledNotConfirmed.stage, 'new');
    assert.equal(scheduledNotConfirmed.scheduledFor?.toISOString(), FUTURE.toISOString());
  });

  it('enforces strict stage transitions, modality constraints, and stage RBAC', () => {
    const order = createOrder(makeContext(), makeOrderInput(), NOW);

    // Preparer cannot confirm
    assert.throws(
      () => transitionOrderStage(order, 'confirmed', PREPARER, NOW),
      (error: unknown) => error instanceof PedidosOperationForbiddenError && error.code === 'pedidos-operation-forbidden',
    );

    // Invalid jump new -> ready
    assert.throws(
      () => transitionOrderStage(order, 'ready', ADMIN, NOW),
      (error: unknown) => error instanceof InvalidOrderTransitionError && error.code === 'invalid-order-transition',
    );

    const confirmed = transitionOrderStage(order, 'confirmed', CONFIRMER, NOW);
    assert.equal(confirmed.stage, 'confirmed');

    // Confirmer cannot start preparation
    assert.throws(
      () => transitionOrderStage(confirmed, 'preparing', CONFIRMER, NOW),
      PedidosOperationForbiddenError,
    );

    const preparing = transitionOrderStage(confirmed, 'preparing', PREPARER, NOW);
    const ready = transitionOrderStage(preparing, 'ready', PREPARER, NOW);

    // Delivery order cannot go ready -> delivered via transitionOrderStage
    assert.throws(() => transitionOrderStage(ready, 'delivered', DISPATCHER, NOW), InvalidOrderTransitionError);

    // Preparer cannot dispatch
    assert.throws(() => transitionOrderStage(ready, 'in_transit', PREPARER, NOW), PedidosOperationForbiddenError);

    const inTransit = transitionOrderStage(ready, 'in_transit', DISPATCHER, NOW);
    assert.equal(inTransit.stage, 'in_transit');

    // in_transit -> ready must use delivery failure, not direct transition
    assert.throws(() => transitionOrderStage(inTransit, 'ready', ADMIN, NOW), InvalidOrderTransitionError);

    // in_transit -> delivered must use closeOrderDelivery
    assert.throws(() => transitionOrderStage(inTransit, 'delivered', ADMIN, NOW), InvalidOrderTransitionError);

    for (const modality of ['pickup', 'on_site'] as const) {
      const order = createOrder(makeContext(), makeOrderInput({ modality, address: undefined, confirmOnCreate: true }), NOW);
      const ready = transitionOrderStage(transitionOrderStage(order, 'preparing', PREPARER, NOW), 'ready', PREPARER, NOW);
      assert.throws(() => transitionOrderStage(ready, 'in_transit', DISPATCHER, NOW), InvalidOrderTransitionError);
      for (const actor of [NO_CASH_DISPATCHER, DISPATCHER, ADMIN]) {
        assert.throws(() => transitionOrderStage(ready, 'delivered', actor, NOW), InvalidOrderTransitionError);
        assert.throws(() => transitionOrderStage({ ...ready, paid: true }, 'delivered', actor, NOW), InvalidOrderTransitionError);
      }
      const close = (actor: OrderActor) => closeOrderDelivery(ready, { receivedAmount: ready.total }, actor, 'COB-0001', NOW);
      assert.throws(() => close(NO_CASH_DISPATCHER), PedidosOperationForbiddenError);
      assert.throws(() => close(CONFIRMER), PedidosOperationForbiddenError);
      assert.throws(() => closeOrderDelivery({ ...ready, paymentMethod: 'transfer' }, {}, ADMIN, 'COB-0001', NOW),
        InvalidPedidosDataError);
      assert.throws(() => closeOrderDelivery({ ...ready, paid: true }, { receivedAmount: 1 }, ADMIN, 'COB-0001', NOW),
        InvalidPedidosDataError);
      const { order: delivered, journalEntry } = close(DISPATCHER);
      assert.equal(delivered.stage, 'delivered');
      assert.equal(delivered.paid, true);
      assert.equal(delivered.deliveredAt, NOW);
      assert.equal(delivered.paymentClosing?.receiptReference, journalEntry.reference);
      assert.equal(journalEntry.netAmount, ready.total);
    }
  });

  it('updates/clears logistics and schedules/activates non-terminal orders', () => {
    const order = createOrder(makeContext(), makeOrderInput(), NOW);
    const withLogistics = updateOrderLogistics(
      order,
      { carrier: 'servientrega', courierName: 'Mario', trackingNumber: 'TRK-99' },
      DISPATCHER,
      NOW,
    );
    assert.equal(withLogistics.carrier, 'servientrega');
    assert.equal(withLogistics.courierName, 'Mario');
    assert.equal(withLogistics.trackingNumber, 'TRK-99');

    const cleared = updateOrderLogistics(withLogistics, { trackingNumber: null, courierName: '  ' }, ADMIN, NOW);
    assert.equal(cleared.carrier, 'servientrega');
    assert.equal(cleared.courierName, undefined);
    assert.equal(cleared.trackingNumber, undefined);

    const confirmed = transitionOrderStage(cleared, 'confirmed', CONFIRMER, NOW);
    const scheduled = scheduleOrActivateOrder(confirmed, FUTURE, CONFIRMER, NOW);
    assert.equal(scheduled.stage, 'new');
    assert.equal(scheduled.scheduledFor?.toISOString(), FUTURE.toISOString());

    const activated = scheduleOrActivateOrder(scheduled, null, CONFIRMER, NOW);
    assert.equal(activated.stage, 'new');
    assert.equal(activated.scheduledFor, null);

    assert.throws(() => scheduleOrActivateOrder(activated, PAST, CONFIRMER, NOW), InvalidPedidosDataError);
  });

  it('activates at or after the scheduled instant without mutating the original order', () => {
    const order = createOrder(makeContext(), makeOrderInput({ scheduledFor: FUTURE }), NOW);
    const before = structuredClone(order);
    for (const time of [FUTURE, new Date(FUTURE.getTime() + 1)]) {
      const next = activateDueScheduledOrder(order, time);
      assert.ok(next);
      assert.equal(next.stage, 'new');
      assert.equal(next.scheduledFor, null);
      assert.equal(next.updatedAt, time);
      assert.equal(next.statusHistory.length, before.statusHistory.length + 1);
      assert.equal(next.statusHistory.at(-1)?.operator, 'Sistema');
      assert.equal(next.operatorTrail.length, before.operatorTrail.length + 1);
      assert.equal(next.operatorTrail.at(-1)?.actorId, 'scheduler');
      assert.equal(activateDueScheduledOrder(next, time), null);
    }
    assert.deepEqual(order, before);
  });

  it('ignores unscheduled, future, terminal and in-transit orders', () => {
    const order = createOrder(makeContext(), makeOrderInput(), NOW);
    assert.equal(activateDueScheduledOrder(order, NOW), null);
    assert.equal(activateDueScheduledOrder({ ...order, scheduledFor: FUTURE }, NOW), null);
    for (const stage of ['cancelled', 'delivered', 'in_transit'] as const) {
      const blocked = { ...order, stage, scheduledFor: PAST };
      const before = structuredClone(blocked);
      assert.equal(activateDueScheduledOrder(blocked, NOW), null);
      assert.deepEqual(blocked, before);
    }
  });

  it('opens only pending incidents and validates destination, recipient and local calendar dates', () => {
    const order = createOrder(makeContext(), makeOrderInput(), NOW);
    const failed = recordOrderDeliveryFailure({ ...order, stage: 'ready' }, { motive: 'other', detail: 'Locked', outcome: 'retry' }, ADMIN, NOW);
    const [attempt] = failed.deliveryAttempts;
    const opened = openOrderIncident(failed, attempt.id, NOW);
    assert.equal(attempt.status, 'pending');
    assert.equal(opened.deliveryAttempts[0].status, 'open');
    assert.equal(openOrderIncident(opened, attempt.id, FUTURE), opened);
    const input = { notes: 'Call on arrival', recipientName: 'Ana', resolution: 'date' as const, retryDate: '2026-06-10' };
    const resolve = (changes: Partial<Parameters<typeof resolveOrderIncident>[2]>) =>
      resolveOrderIncident(opened, attempt.id, { ...input, ...changes }, ADMIN, new Date('2026-06-11T01:00Z'), 'America/Bogota');
    assert.equal(resolve({}).deliveryAttempts[0].retryDate, input.retryDate);
    for (const change of [
      { retryDate: '2026-06-09' }, { retryDate: '2026-02-30' }, { notes: '   short   ' }, { notes: 'x'.repeat(51) },
      { recipientName: ' X ' }, { recipientPhone: 'test' }, { resolution: 'new_address', retryDate: undefined },
      { resolution: 'change_city', retryDate: undefined },
    ] as const) assert.throws(() => resolve(change), InvalidPedidosDataError);
    const resolved = resolve({ resolution: 'change_city', retryDate: undefined, newCity: 'Cali', newAddress: 'Street 1' });
    assert.deepEqual(resolved.address, { city: 'Cali', street: 'Street 1' });
    assert.equal(openOrderIncident(resolved, attempt.id, FUTURE), resolved);
    assert.throws(() => resolveOrderIncident(resolved, attempt.id, input, ADMIN, NOW, 'UTC'), InvalidPedidosDataError);
  });

  it('handles delivery failure retry and admin-only post-dispatch cancellation with unit reconciliation', () => {
    const base = createOrder(makeContext(), makeOrderInput({ confirmOnCreate: true, paid: true }), NOW);
    const ready = transitionOrderStage(transitionOrderStage(base, 'preparing', PREPARER, NOW), 'ready', PREPARER, NOW);
    const inTransit = transitionOrderStage(ready, 'in_transit', DISPATCHER, NOW);

    // Retry by dispatcher returns to ready with urgent=true
    const retried = recordOrderDeliveryFailure(
      inTransit,
      { motive: 'no_answer', detail: 'Called 3 times', outcome: 'retry', returnStatus: 'pending_return' },
      DISPATCHER,
      NOW,
    );
    assert.equal(retried.stage, 'ready');
    assert.equal(retried.urgent, true);
    assert.equal(retried.scheduledFor, null);
    assert.equal(retried.deliveryAttempts.length, 1);
    assert.equal(retried.deliveryAttempts[0].attemptNumber, 1);

    const inTransitAgain = transitionOrderStage(retried, 'in_transit', DISPATCHER, NOW);

    // Dispatcher CANNOT cancel post-dispatch
    assert.throws(
      () =>
        recordOrderDeliveryFailure(
          inTransitAgain,
          { motive: 'rejected', outcome: 'cancel', returnStatus: 'returned_intact' },
          DISPATCHER,
          NOW,
        ),
      PedidosOperationForbiddenError,
    );

    // Unit reconciliation mismatch rejected
    assert.throws(
      () =>
        recordOrderDeliveryFailure(
          inTransitAgain,
          {
            motive: 'rejected',
            outcome: 'cancel',
            returnStatus: 'partial_return',
            unitsSent: 3,
            unitsRecovered: 1,
            unitsMissing: 1,
          },
          ADMIN,
          NOW,
        ),
      InvalidPedidosDataError,
    );

    // Admin cancels with valid unit reconciliation; paid order gets refundStatus='pending'
    const cancelled = recordOrderDeliveryFailure(
      inTransitAgain,
      {
        motive: 'rejected',
        detail: 'Damaged box',
        outcome: 'cancel',
        returnStatus: 'partial_return',
        unitsSent: 3,
        unitsRecovered: 2,
        unitsMissing: 1,
      },
      ADMIN,
      NOW,
    );
    assert.equal(cancelled.stage, 'cancelled');
    assert.equal(cancelled.cancellation?.cause, 'undeliverable');
    assert.equal(cancelled.cancellation?.refundStatus, 'pending');
    assert.equal(cancelled.deliveryAttempts.length, 2);
  });

  it('validates cash/cod closing, rejects insufficient amount without mutating, and emits payment journal entry', () => {
    const base = createOrder(makeContext(), makeOrderInput({ confirmOnCreate: true, paymentMethod: 'cod' }), NOW);
    const inTransit = transitionOrderStage(
      transitionOrderStage(transitionOrderStage(base, 'preparing', PREPARER, NOW), 'ready', PREPARER, NOW),
      'in_transit',
      DISPATCHER,
      NOW,
    );

    // Insufficient cash rejected with 400 invalid-pedidos-data
    assert.throws(
      () => closeOrderDelivery(inTransit, { receivedAmount: 35000 }, DISPATCHER, 'COB-0001', NOW),
      (error: unknown) => {
        assert.ok(error instanceof InvalidPedidosDataError);
        assert.equal(error.code, 'invalid-pedidos-data');
        assert.ok(error.fields.receivedAmount);
        return true;
      },
    );
    assert.equal(inTransit.stage, 'in_transit');
    assert.equal(inTransit.paid, false);

    // Valid cash closing calculates change and emits journal entry
    const { order: closed, journalEntry } = closeOrderDelivery(
      inTransit,
      { receivedAmount: 50000, recipientName: 'Laura Perez', cashCustodian: 'Mario' },
      DISPATCHER,
      'COB-0001',
      NOW,
      { key: 'close-key-1234', fingerprint: 'fp-close' },
    );
    assert.equal(closed.stage, 'delivered');
    assert.equal(closed.paid, true);
    assert.equal(closed.paidWith, 50000);
    assert.equal(closed.paymentClosing?.receiptReference, 'COB-0001');
    assert.equal(closed.paymentClosing?.expectedAmount, 40000);
    assert.equal(closed.paymentClosing?.receivedAmount, 50000);
    assert.equal(closed.paymentClosing?.changeAmount, 10000);
    assert.equal(closed.paymentClosing?.balance, 0);
    assert.equal(journalEntry.reference, 'COB-0001');
    assert.equal(journalEntry.direction, 'in');
    assert.equal(journalEntry.netAmount, 40000);
    assert.equal(journalEntry.changeAmount, 10000);
    assert.equal(journalEntry.balanceAfter, 0);
  });

  it('records and reverses payments and enforces cancellation RBAC and cause rules', () => {
    const order = createOrder(makeContext(), makeOrderInput({ paymentMethod: 'cash' }), NOW);

    // Insufficient cash in recordOrderPayment rejected
    assert.throws(
      () => recordOrderPayment(order, { paid: true, receivedAmount: 10000 }, CONFIRMER, 'COB-0001', NOW),
      InvalidPedidosDataError,
    );

    const { order: paidOrder, journalEntry: payEntry } = recordOrderPayment(
      order,
      { paid: true, receivedAmount: 45000 },
      CONFIRMER,
      'COB-0001',
      NOW,
    );
    assert.equal(paidOrder.paid, true);
    assert.equal(payEntry?.direction, 'in');
    assert.equal(payEntry?.changeAmount, 5000);

    const { order: unpaidOrder, journalEntry: revEntry } = recordOrderPayment(
      paidOrder,
      { paid: false, note: 'Wrong order' },
      ADMIN,
      'COB-0002',
      NOW,
    );
    assert.equal(unpaidOrder.paid, false);
    assert.equal(revEntry?.direction, 'out');
    assert.equal(revEntry?.balanceAfter, 40000);

    // Cancellation: preparer/dispatcher forbidden before in_transit
    assert.throws(() => cancelOrder(paidOrder, { cause: 'customer_request' }, PREPARER, NOW), PedidosOperationForbiddenError);
    assert.throws(() => cancelOrder(paidOrder, { cause: 'customer_request' }, DISPATCHER, NOW), PedidosOperationForbiddenError);

    // cause === 'other' requires non-empty reason
    assert.throws(() => cancelOrder(paidOrder, { cause: 'other', reason: '   ' }, CONFIRMER, NOW), InvalidPedidosDataError);

    // Confirmer can cancel before in_transit; paid order gets refundStatus='pending'
    const cancelledPaid = cancelOrder(paidOrder, { cause: 'other', reason: 'Customer changed mind' }, CONFIRMER, NOW);
    assert.equal(cancelledPaid.stage, 'cancelled');
    assert.equal(cancelledPaid.cancellation?.refundStatus, 'pending');

    // Cannot record payment on cancelled order
    assert.throws(
      () => recordOrderPayment(cancelledPaid, { paid: true }, ADMIN, 'COB-0003', NOW),
      InvalidOrderTransitionError,
    );

    // in_transit cancellation is admin-only
    const inTransit = transitionOrderStage(
      transitionOrderStage(
        transitionOrderStage(
          transitionOrderStage(unpaidOrder, 'confirmed', CONFIRMER, NOW),
          'preparing',
          PREPARER,
          NOW,
        ),
        'ready',
        PREPARER,
        NOW,
      ),
      'in_transit',
      DISPATCHER,
      NOW,
    );
    assert.throws(() => cancelOrder(inTransit, { cause: 'customer_request' }, CONFIRMER, NOW), PedidosOperationForbiddenError);
    const adminCancelled = cancelOrder(inTransit, { cause: 'customer_request' }, ADMIN, NOW);
    assert.equal(adminCancelled.stage, 'cancelled');
    assert.equal(adminCancelled.cancellation?.refundStatus, 'none');
  });

  it('enforces creation policy rules (modality, paymentMethod, out-of-hours, minimum order, shipping pricing)', () => {
    assert.deepEqual(
      mapConfigPaymentMethodsToOrderMethods(['cash_on_delivery', 'bank_transfer', 'payment_link', 'in_store']),
      ['cod', 'transfer', 'card', 'cash'],
    );

    const basePolicy: OrderCreationPolicy = {
      modalities: ['delivery', 'pickup'],
      allowedPaymentMethods: ['cod', 'transfer'],
      shippingPricingMode: 'free_from',
      flatShippingFee: 8000,
      freeShippingThreshold: 50000,
      minimumOrderActive: true,
      minimumOrderAmount: 20000,
      outOfHoursPolicy: 'reject',
      outOfHoursAutoReply: true,
      outOfHoursMessage: 'Estamos cerrados hasta las 8am.',
      openNow: true,
    };

    // In binary floating point, 3 * 25000.07 + 0.79 falls just below 75001.
    const threshold = { ...basePolicy, minimumOrderAmount: 75001, freeShippingThreshold: 75001 };
    const boundary = makeOrderInput({
      items: [{ name: 'Coffee', quantity: 3, unitPrice: 25000.07 }],
      extraCharges: [{ label: 'Packaging', amount: 0.79 }],
    });
    const exact = createOrder(makeContext({ policy: threshold }), boundary, NOW);
    assert.equal(exact.total, 75001);
    assert.equal(exact.shippingFee, 0);
    assert.throws(() => createOrder(makeContext({ policy: threshold }), {
      ...boundary, extraCharges: [{ label: 'Packaging', amount: 0.78 }],
    }, NOW), InvalidPedidosDataError);

    // Disabled modality rejected
    assert.throws(
      () =>
        createOrder(
          makeContext({ policy: basePolicy }),
          makeOrderInput({ modality: 'on_site', address: undefined }),
          NOW,
        ),
      (error: unknown) => error instanceof InvalidPedidosDataError && Boolean(error.fields.modality),
    );

    // Disabled payment method rejected
    assert.throws(
      () => createOrder(makeContext({ policy: basePolicy }), makeOrderInput({ paymentMethod: 'card' }), NOW),
      (error: unknown) => error instanceof InvalidPedidosDataError && Boolean(error.fields.paymentMethod),
    );

    // Out-of-hours reject blocks unscheduled orders with auto-reply message, allows scheduled orders
    const closedPolicy: OrderCreationPolicy = { ...basePolicy, openNow: false };
    assert.throws(
      () => createOrder(makeContext({ policy: closedPolicy }), makeOrderInput(), NOW),
      (error: unknown) =>
        error instanceof PedidosOutOfHoursError &&
        error.code === 'out-of-hours' &&
        error.message.includes('Estamos cerrados hasta las 8am.'),
    );
    const scheduledWhileClosed = createOrder(
      makeContext({ policy: closedPolicy }),
      makeOrderInput({ scheduledFor: FUTURE }),
      NOW,
    );
    assert.equal(scheduledWhileClosed.stage, 'new');

    // Minimum order amount enforced for delivery
    assert.throws(
      () =>
        createOrder(
          makeContext({ policy: basePolicy }),
          makeOrderInput({ items: [{ name: 'Coffee', quantity: 1, unitPrice: 10000 }], extraCharges: [] }),
          NOW,
        ),
      (error: unknown) =>
        error instanceof InvalidPedidosDataError &&
        error.fields.total?.includes('below-minimum-order'),
    );

    // free_from: below threshold defaults to flatShippingFee when shippingFee omitted
    const belowFree = createOrder(
      makeContext({ policy: basePolicy }),
      makeOrderInput({
        items: [{ name: 'Combo', quantity: 1, unitPrice: 30000 }],
        extraCharges: [],
        shippingFee: undefined,
      }),
      NOW,
    );
    assert.equal(belowFree.shippingFee, 8000);
    assert.equal(belowFree.total, 38000);

    // free_from: at/above threshold forces 0 even when client passes shippingFee
    const aboveFree = createOrder(
      makeContext({ policy: basePolicy }),
      makeOrderInput({
        items: [{ name: 'Family Pack', quantity: 1, unitPrice: 60000 }],
        extraCharges: [],
        shippingFee: 9000,
      }),
      NOW,
    );
    assert.equal(aboveFree.shippingFee, 0);
    assert.equal(aboveFree.total, 60000);

    // fixed pricing defaults to flatShippingFee when omitted; to_confirm defaults to 0
    const fixedOrder = createOrder(
      makeContext({ policy: { ...basePolicy, shippingPricingMode: 'fixed', flatShippingFee: 7000 } }),
      makeOrderInput({ shippingFee: undefined }),
      NOW,
    );
    assert.equal(fixedOrder.shippingFee, 7000);

    const toConfirmOrder = createOrder(
      makeContext({ policy: { ...basePolicy, shippingPricingMode: 'to_confirm', flatShippingFee: 7000 } }),
      makeOrderInput({ shippingFee: undefined }),
      NOW,
    );
    assert.equal(toConfirmOrder.shippingFee, 0);
  });

  it('enforces requirePrepaymentBeforePrep, cancellationLimit, and canCollectCash permissions', () => {
    const unpaid = createOrder(makeContext(), makeOrderInput({ confirmOnCreate: true, paid: false }), NOW);

    // Prepayment required blocks confirmed -> preparing until paid
    assert.throws(
      () =>
        transitionOrderStage(unpaid, 'preparing', PREPARER, NOW, undefined, undefined, {
          requirePrepaymentBeforePrep: true,
        }),
      (error: unknown) =>
        error instanceof InvalidOrderTransitionError &&
        error.message.includes('Prepayment is required before moving order to preparation'),
    );

    // Operator without cash permission cannot record payment
    assert.throws(
      () => recordOrderPayment(unpaid, { paid: true, receivedAmount: 40000 }, NO_CASH_CONFIRMER, 'COB-0001', NOW),
      (error: unknown) =>
        error instanceof PedidosOperationForbiddenError &&
        error.message.includes('Recording payment requires explicit cash permission'),
    );

    // Authorized operator can record payment, then order can move to preparing
    const { order: paid, journalEntry: payEntry } = recordOrderPayment(
      unpaid,
      { paid: true, receivedAmount: 40000 },
      CONFIRMER,
      'COB-0001',
      NOW,
    );
    assert.equal(payEntry?.authorizedBy, CONFIRMER.email);
    assert.equal(payEntry?.cashCustodian, CONFIRMER.name);

    const preparing = transitionOrderStage(paid, 'preparing', PREPARER, NOW, undefined, undefined, {
      requirePrepaymentBeforePrep: true,
    });
    assert.equal(preparing.stage, 'preparing');

    // Close delivery on unpaid order requires canCollectCash
    const unpaidInTransit = transitionOrderStage(
      transitionOrderStage(transitionOrderStage(unpaid, 'preparing', PREPARER, NOW), 'ready', PREPARER, NOW),
      'in_transit',
      NO_CASH_DISPATCHER,
      NOW,
    );
    assert.throws(
      () => closeOrderDelivery(unpaidInTransit, { receivedAmount: 40000 }, NO_CASH_DISPATCHER, 'COB-0002', NOW),
      (error: unknown) =>
        error instanceof PedidosOperationForbiddenError &&
        error.message.includes('Cash collection requires explicit cash permission'),
    );

    // Authorized dispatcher closes unpaid delivery and records authorizedBy & cashCustodian
    const { order: closedUnpaid, journalEntry: closeEntry } = closeOrderDelivery(
      unpaidInTransit,
      { receivedAmount: 40000 },
      DISPATCHER,
      'COB-0002',
      NOW,
    );
    assert.equal(closedUnpaid.paymentClosing?.authorizedBy, DISPATCHER.email);
    assert.equal(closedUnpaid.paymentClosing?.cashCustodian, DISPATCHER.name);
    assert.equal(closeEntry.authorizedBy, DISPATCHER.email);
    assert.equal(closeEntry.cashCustodian, DISPATCHER.name);

    // Already-paid order CAN be closed by dispatcher without canCollectCash
    const paidInTransit = transitionOrderStage(
      transitionOrderStage(preparing, 'ready', PREPARER, NOW),
      'in_transit',
      NO_CASH_DISPATCHER,
      NOW,
    );
    const closedPaid = closeOrderDelivery(paidInTransit, {}, NO_CASH_DISPATCHER, 'COB-0003', NOW);
    assert.equal(closedPaid.order.stage, 'delivered');

    // cancellationLimit enforcement for operators vs admin
    const newOrder = createOrder(makeContext(), makeOrderInput(), NOW);
    const confirmedOrder = transitionOrderStage(newOrder, 'confirmed', CONFIRMER, NOW);
    const preparingOrder = transitionOrderStage(confirmedOrder, 'preparing', PREPARER, NOW);

    // 'never' blocks operator even on 'new', admin still allowed
    assert.throws(
      () => cancelOrder(newOrder, { cause: 'customer_request' }, CONFIRMER, NOW, undefined, { cancellationLimit: 'never' }),
      PedidosOperationForbiddenError,
    );
    assert.equal(
      cancelOrder(newOrder, { cause: 'customer_request' }, ADMIN, NOW, undefined, { cancellationLimit: 'never' }).stage,
      'cancelled',
    );

    // 'before_confirmation' allows 'new', blocks 'confirmed'
    assert.equal(
      cancelOrder(newOrder, { cause: 'customer_request' }, CONFIRMER, NOW, undefined, {
        cancellationLimit: 'before_confirmation',
      }).stage,
      'cancelled',
    );
    assert.throws(
      () =>
        cancelOrder(confirmedOrder, { cause: 'customer_request' }, CONFIRMER, NOW, undefined, {
          cancellationLimit: 'before_confirmation',
        }),
      PedidosOperationForbiddenError,
    );

    // 'before_preparation' allows 'confirmed', blocks 'preparing'
    assert.equal(
      cancelOrder(confirmedOrder, { cause: 'customer_request' }, CONFIRMER, NOW, undefined, {
        cancellationLimit: 'before_preparation',
      }).stage,
      'cancelled',
    );
    assert.throws(
      () =>
        cancelOrder(preparingOrder, { cause: 'customer_request' }, CONFIRMER, NOW, undefined, {
          cancellationLimit: 'before_preparation',
        }),
      PedidosOperationForbiddenError,
    );

    // 'before_dispatch' allows 'preparing' and 'ready'
    assert.equal(
      cancelOrder(preparingOrder, { cause: 'customer_request' }, CONFIRMER, NOW, undefined, {
        cancellationLimit: 'before_dispatch',
      }).stage,
      'cancelled',
    );
  });
});


describe('Pedidos operator permission boundaries', () => {
  for (const actor of [ADMIN, CONFIRMER, PREPARER, DISPATCHER, NO_CASH_CONFIRMER]) {
    it(`enforces stage permissions for ${actor.name}`, () => {
      const canConfirm = actor.role === 'admin' || actor.stages.includes('confirmation');
      const canDispatch = actor.role === 'admin' || actor.stages.includes('dispatch');
      const order = createOrder(makeContext(), makeOrderInput(), NOW);
      const create = () => createOrder(makeContext({ actor }), makeOrderInput(), NOW);
      const logistics = () => updateOrderLogistics(order, { trackingNumber: 'TEST' }, actor, NOW);
      const schedule = () => scheduleOrActivateOrder(order, FUTURE, actor, NOW);
      const activate = () => scheduleOrActivateOrder({ ...order, scheduledFor: FUTURE }, null, actor, NOW);
      if (canConfirm) {
        assert.equal(create().stage, 'new');
        assert.equal(schedule().scheduledFor?.toISOString(), FUTURE.toISOString());
        assert.equal(activate().scheduledFor, null);
      } else {
        for (const action of [create, schedule, activate]) assert.throws(action, PedidosOperationForbiddenError);
      }
      if (canDispatch) assert.equal(logistics().trackingNumber, 'TEST');
      else assert.throws(logistics, PedidosOperationForbiddenError);
    });
  }

  it('requires cash permission and enough money when creating a paid order', () => {
    assert.throws(() => createOrder(makeContext({ actor: NO_CASH_CONFIRMER }), makeOrderInput({ paid: true }), NOW), PedidosOperationForbiddenError);
    for (const actor of [ADMIN, CONFIRMER]) {
      for (const paymentMethod of ['cash', 'cod', 'transfer', 'card']) {
        assert.throws(() => createOrder(makeContext({ actor }), makeOrderInput({ paid: true, paidWith: 39999, paymentMethod }), NOW), InvalidPedidosDataError);
        const paid = createOrder(makeContext({ actor }), makeOrderInput({ paid: true, paidWith: 40000, paymentMethod }), NOW);
        assert.equal(paid.paid, true);
        assert.equal(paid.paidWith, paid.total);
      }
      assert.equal(createOrder(makeContext({ actor }), makeOrderInput({ paid: true }), NOW).paid, true);
    }
  });
});
