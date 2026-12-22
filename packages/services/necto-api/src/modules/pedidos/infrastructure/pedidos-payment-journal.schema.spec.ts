import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Mongoose } from 'mongoose';
import type { OrderActor } from '../domain/order';
import {
  closeOrderDelivery,
  createOrder,
  recordOrderPayment,
  transitionOrderStage,
} from '../domain/order-operations';
import { PedidosPaymentJournalRecord, PedidosPaymentJournalSchema } from './pedidos-payment-journal.schema';

const ADMIN: OrderActor = {
  name: 'Ana Admin',
  email: 'ana@example.test',
  role: 'admin',
  stages: ['confirmation', 'preparation', 'dispatch'],
  canCollectCash: true,
};

function sampleOrder(now: Date) {
  return createOrder(
    {
      businessId: 'biz-schema-test',
      code: 'P-001',
      configVersion: 1,
      currency: 'COP',
      actor: ADMIN,
    },
    {
      customerName: 'Laura Gomez',
      customerPhone: '+57 300 111 2233',
      items: [{ name: 'Latte', quantity: 2, unitPrice: 12000 }],
      shippingFee: 6000,
      modality: 'delivery',
      address: { street: 'Calle 10 # 20-30', city: 'Bogota' },
      paymentMethod: 'cod',
      confirmOnCreate: true,
    },
    now,
  );
}

describe('PedidosPaymentJournalSchema validation', () => {
  const mongoose = new Mongoose();
  const JournalModel = mongoose.model<PedidosPaymentJournalRecord>(
    PedidosPaymentJournalRecord.name,
    PedidosPaymentJournalSchema,
  );

  it('validates payment charge, reversal, and delivery close entries when Idempotency-Key is omitted', async () => {
    const now = new Date('2026-06-10T15:00:00.000Z');
    const created = sampleOrder(now);

    const charged = recordOrderPayment(created, { paid: true, receivedAmount: 30000 }, ADMIN, 'COB-0001', now);
    assert.ok(charged.journalEntry);
    assert.equal(charged.journalEntry.idempotencyFingerprint, '');
    const chargeDoc = new JournalModel({ ...charged.journalEntry });
    await chargeDoc.validate();

    const reversed = recordOrderPayment(charged.order, { paid: false, note: 'Wrong order' }, ADMIN, 'COB-0002', now);
    assert.ok(reversed.journalEntry);
    assert.equal(reversed.journalEntry.idempotencyFingerprint, '');
    const reversalDoc = new JournalModel({ ...reversed.journalEntry });
    await reversalDoc.validate();

    const prep = transitionOrderStage(created, 'preparing', ADMIN, now);
    const ready = transitionOrderStage(prep, 'ready', ADMIN, now);
    const inTransit = transitionOrderStage(ready, 'in_transit', ADMIN, now);
    const closed = closeOrderDelivery(inTransit, { receivedAmount: 40000 }, ADMIN, 'COB-0003', now);
    assert.equal(closed.journalEntry.idempotencyFingerprint, '');
    const closeDoc = new JournalModel({ ...closed.journalEntry });
    await closeDoc.validate();
  });

  it('defaults omitted idempotencyFingerprint to empty string and still validates entries with a client key', async () => {
    const now = new Date('2026-06-10T15:00:00.000Z');
    const created = sampleOrder(now);

    const chargedWithKey = recordOrderPayment(
      created,
      { paid: true, receivedAmount: 30000 },
      ADMIN,
      'COB-0004',
      now,
      { key: 'client-key-0001', fingerprint: 'sha256-fingerprint' },
    );
    assert.ok(chargedWithKey.journalEntry);
    const withKeyDoc = new JournalModel({ ...chargedWithKey.journalEntry });
    await withKeyDoc.validate();
    assert.equal(withKeyDoc.idempotencyFingerprint, 'sha256-fingerprint');

    const withoutField = { ...chargedWithKey.journalEntry } as Partial<PedidosPaymentJournalRecord>;
    delete withoutField.idempotencyFingerprint;
    const defaultDoc = new JournalModel(withoutField);
    await defaultDoc.validate();
    assert.equal(defaultDoc.idempotencyFingerprint, '');
  });
});
