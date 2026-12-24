import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { PedidosIdempotencyConflictError } from '../domain/errors';
import type {
  CancellationCause,
  DeliveryFailureMotive,
  DeliveryFailureOutcome,
  OrderActorRole,
  OrderAddress,
  OrderChannel,
  OrderModality,
  OrderPaymentMethod,
  OrderStage,
  PedidosOrder,
  RefundStatus,
  ReturnStatus,
} from '../domain/order';
import { TERMINAL_ORDER_STAGES } from '../domain/order';
import { PedidosOrderRepository, SCHEDULED_BATCH_SIZE, type ExpiringOrderRef, type ScheduledOrderRef } from '../domain/pedidos-order.repository';
import { PedidosOrderCounterRecord, PedidosOrderRecord } from './pedidos-order.schema';

type LeanOrder = PedidosOrderRecord & { _id?: unknown };

const ORDER_COUNTER_KIND = 'order';

const OPTIONAL_ORDER_FIELDS = [
  'table',
  'address',
  'carrier',
  'courierName',
  'trackingNumber',
  'paidWith',
  'paymentClosing',
  'notes',
  'cancellation',
  'deliveredAt',
] as const;

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

function mapAddress(record: OrderAddress): OrderAddress {
  return {
    street: record.street,
    ...(record.neighborhood !== undefined ? { neighborhood: record.neighborhood } : {}),
    ...(record.reference !== undefined ? { reference: record.reference } : {}),
    ...(record.department !== undefined ? { department: record.department } : {}),
    ...(record.city !== undefined ? { city: record.city } : {}),
    ...(record.notes !== undefined ? { notes: record.notes } : {}),
  };
}

function mapAttempts(record: Pick<LeanOrder, 'deliveryAttempts'>) {
  return (record.deliveryAttempts ?? []).map((attempt) => ({
    ...attempt,
    status: attempt.status ?? (attempt.outcome === 'cancel' ? 'resolved' : 'pending'),
    motive: attempt.motive as DeliveryFailureMotive,
    outcome: attempt.outcome as DeliveryFailureOutcome,
    returnStatus: attempt.returnStatus as ReturnStatus,
  }));
}

function toDomain(record: LeanOrder): PedidosOrder {
  return {
    id: record.id,
    businessId: record.businessId,
    code: record.code,
    version: record.version,
    configVersion: record.configVersion,
    currency: record.currency,
    customerName: record.customerName,
    customerPhone: record.customerPhone,
    normalizedPhone: record.normalizedPhone,
    items: (record.items ?? []).map((item) => ({
      id: item.id,
      ...(item.productId !== undefined ? { productId: item.productId } : {}),
      name: item.name,
      ...(item.variant !== undefined ? { variant: item.variant } : {}),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      ...(item.image !== undefined ? { image: item.image } : {}),
    })),
    extraCharges: (record.extraCharges ?? []).map((charge) => ({
      id: charge.id,
      label: charge.label,
      amount: charge.amount,
    })),
    shippingFee: record.shippingFee,
    subtotal: record.subtotal,
    total: record.total,
    modality: record.modality as OrderModality,
    ...(record.table !== undefined && record.table !== null ? { table: record.table } : {}),
    ...(record.address ? { address: mapAddress(record.address) } : {}),
    ...(record.carrier !== undefined && record.carrier !== null ? { carrier: record.carrier } : {}),
    ...(record.courierName !== undefined && record.courierName !== null ? { courierName: record.courierName } : {}),
    ...(record.trackingNumber !== undefined && record.trackingNumber !== null
      ? { trackingNumber: record.trackingNumber }
      : {}),
    paymentMethod: record.paymentMethod as OrderPaymentMethod,
    paid: record.paid,
    ...(record.paidWith !== undefined && record.paidWith !== null ? { paidWith: record.paidWith } : {}),
    ...(record.paymentClosing
      ? {
          paymentClosing: {
            receiptReference: record.paymentClosing.receiptReference,
            expectedAmount: record.paymentClosing.expectedAmount,
            receivedAmount: record.paymentClosing.receivedAmount,
            changeAmount: record.paymentClosing.changeAmount,
            balance: record.paymentClosing.balance,
            currency: record.paymentClosing.currency,
            recipientName: record.paymentClosing.recipientName,
            closedBy: record.paymentClosing.closedBy,
            ...(record.paymentClosing.authorizedBy !== undefined
              ? { authorizedBy: record.paymentClosing.authorizedBy }
              : {}),
            cashCustodian: record.paymentClosing.cashCustodian,
            closedAt: record.paymentClosing.closedAt,
            ...(record.paymentClosing.idempotencyKey !== undefined
              ? { idempotencyKey: record.paymentClosing.idempotencyKey }
              : {}),
          },
        }
      : {}),
    channel: record.channel as OrderChannel,
    ...(record.conversationId ? { conversationId: record.conversationId } : {}),
    ...(record.receiptId ? { receiptId: record.receiptId } : {}),
    stage: record.stage as OrderStage,
    scheduledFor: record.scheduledFor ?? null,
    ...(record.workflow ? { workflow: record.workflow } : {}),
    urgent: record.urgent,
    ...(record.notes !== undefined && record.notes !== null ? { notes: record.notes } : {}),
    ...(record.cancellation
      ? {
          cancellation: {
            cause: record.cancellation.cause as CancellationCause,
            reason: record.cancellation.reason,
            cancelledBy: record.cancellation.cancelledBy,
            cancelledAt: record.cancellation.cancelledAt,
            refundStatus: record.cancellation.refundStatus as RefundStatus,
          },
        }
      : {}),
    deliveryAttempts: mapAttempts(record),
    statusHistory: (record.statusHistory ?? []).map((entry) => ({
      id: entry.id,
      ...(entry.fromStage !== undefined ? { fromStage: entry.fromStage as OrderStage } : {}),
      stage: entry.stage as OrderStage,
      label: entry.label,
      at: entry.at,
      operator: entry.operator,
      ...(entry.actorId !== undefined ? { actorId: entry.actorId } : {}),
      ...(entry.role !== undefined ? { role: entry.role as OrderActorRole } : {}),
      ...(entry.note !== undefined ? { note: entry.note } : {}),
    })),
    operatorTrail: (record.operatorTrail ?? []).map((entry) => ({
      id: entry.id,
      operator: entry.operator,
      ...(entry.actorId !== undefined ? { actorId: entry.actorId } : {}),
      action: entry.action,
      at: entry.at,
    })),
    ...(record.deliveredAt !== undefined && record.deliveredAt !== null ? { deliveredAt: record.deliveredAt } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.idempotencyKey !== undefined && record.idempotencyKey !== null
      ? { idempotencyKey: record.idempotencyKey }
      : {}),
    ...(record.idempotencyFingerprint !== undefined && record.idempotencyFingerprint !== null
      ? { idempotencyFingerprint: record.idempotencyFingerprint }
      : {}),
  };
}

@Injectable()
export class MongoPedidosOrderRepository extends PedidosOrderRepository implements OnModuleInit {
  constructor(
    @InjectModel(PedidosOrderRecord.name) private readonly model: Model<PedidosOrderRecord>,
    @InjectModel(PedidosOrderCounterRecord.name) private readonly counterModel: Model<PedidosOrderCounterRecord>,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([this.model.init(), this.counterModel.init()]);
  }

  async nextOrderCode(businessId: string): Promise<string> {
    const counter = await this.counterModel
      .findOneAndUpdate(
        { businessId, kind: ORDER_COUNTER_KIND },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
      )
      .lean<PedidosOrderCounterRecord>();
    const seq = counter?.seq ?? 1;
    return `P-${String(seq).padStart(3, '0')}`;
  }

  async findByBusinessId(businessId: string): Promise<PedidosOrder[]> {
    const records = await this.model.find({ businessId }).sort({ createdAt: -1, id: -1 }).lean<LeanOrder[]>();
    return records.map(toDomain);
  }

  async findDueScheduled(now: Date, limit = SCHEDULED_BATCH_SIZE, after?: ScheduledOrderRef) {
    if (limit <= 0) return [];
    const query = this.model.find({
      scheduledFor: { $type: 'date', $lte: now },
      stage: { $nin: [...TERMINAL_ORDER_STAGES, 'in_transit'] },
    });
    if (after) {
      query.or([
        { scheduledFor: { $gt: after.scheduledFor } },
        { scheduledFor: after.scheduledFor, id: { $gt: after.id } },
      ]);
    }
    return query.select({ _id: 0, businessId: 1, id: 1, scheduledFor: 1 })
      .sort({ scheduledFor: 1, id: 1 }).limit(limit).lean<ScheduledOrderRef[]>();
  }

  async findExpiredConfirmations(now: Date, limit: number, after?: ExpiringOrderRef) {
    if (limit <= 0) return [];
    const query = this.model.find({
      stage: 'new', scheduledFor: null, 'workflow.expiryAction': 'auto_cancel',
      'workflow.dueAt': { $type: 'date', $lte: now },
    });
    if (after) {
      query.or([
        { 'workflow.dueAt': { $gt: after.dueAt } },
        { 'workflow.dueAt': after.dueAt, id: { $gt: after.id } },
      ]);
    }
    const rows = await query.select({ _id: 0, businessId: 1, id: 1, 'workflow.dueAt': 1 })
      .sort({ 'workflow.dueAt': 1, id: 1 }).limit(limit).lean<LeanOrder[]>();
    return rows.map(({ businessId, id, workflow }) => ({ businessId, id, dueAt: workflow!.dueAt! }));
  }

  async findWithIncidents(businessId: string) {
    const fields = 'id version code trackingNumber carrier customerName customerPhone address deliveryAttempts';
    const records = await this.model.find({ businessId, 'deliveryAttempts.0': { $exists: true } })
      .select(fields).lean<LeanOrder[]>();
    return records.map(record => ({ ...record, deliveryAttempts: mapAttempts(record) }));
  }

  async findByIncidentId(businessId: string, incidentId: string): Promise<PedidosOrder | null> {
    const record = await this.model.findOne({ businessId, 'deliveryAttempts.id': incidentId }).lean<LeanOrder>();
    return record ? toDomain(record) : null;
  }

  async findByReceiptId(businessId: string, receiptId: string): Promise<PedidosOrder | null> {
    const record = await this.model.findOne({ businessId, receiptId }).lean<LeanOrder>();
    return record ? toDomain(record) : null;
  }

  async findById(businessId: string, orderId: string): Promise<PedidosOrder | null> {
    const record = await this.model.findOne({ businessId, id: orderId }).lean<LeanOrder>();
    return record ? toDomain(record) : null;
  }

  async findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosOrder | null> {
    const record = await this.model.findOne({ businessId, idempotencyKey }).lean<LeanOrder>();
    return record ? toDomain(record) : null;
  }

  async insert(order: PedidosOrder): Promise<PedidosOrder> {
    try {
      const created = await this.model.create({ ...order });
      return toDomain(created.toObject() as LeanOrder);
    } catch (error) {
      if (isDuplicateKeyError(error) && order.idempotencyKey) {
        const existing = await this.findByIdempotencyKey(order.businessId, order.idempotencyKey);
        if (existing) {
          if (existing.idempotencyFingerprint === order.idempotencyFingerprint) return existing;
          throw new PedidosIdempotencyConflictError();
        }
      }
      throw error;
    }
  }

  async replace(order: PedidosOrder, expectedVersion: number): Promise<PedidosOrder | null> {
    const {
      id,
      businessId,
      code: _code,
      createdAt: _createdAt,
      version: _version,
      idempotencyKey: _idempotencyKey,
      idempotencyFingerprint: _idempotencyFingerprint,
      ...rest
    } = order;

    const $set: Record<string, unknown> = { ...rest, version: expectedVersion + 1 };
    const $unset: Record<string, 1> = {};
    for (const field of OPTIONAL_ORDER_FIELDS) {
      if (order[field] === undefined) {
        delete $set[field];
        $unset[field] = 1;
      }
    }

    const update: Record<string, unknown> = { $set };
    if (Object.keys($unset).length > 0) {
      update.$unset = $unset;
    }

    const updated = await this.model
      .findOneAndUpdate({ id, businessId, version: expectedVersion }, update, { returnDocument: 'after' })
      .lean<LeanOrder>();
    return updated ? toDomain(updated) : null;
  }
}
