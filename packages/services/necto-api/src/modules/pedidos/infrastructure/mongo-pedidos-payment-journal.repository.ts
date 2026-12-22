import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { PedidosIdempotencyConflictError } from '../domain/errors';
import type {
  OrderPaymentMethod,
  PaymentJournalDirection,
  PedidosPaymentJournalEntry,
} from '../domain/order';
import { PedidosPaymentJournalRepository } from '../domain/pedidos-payment-journal.repository';
import { PedidosOrderCounterRecord } from './pedidos-order.schema';
import { PedidosPaymentJournalRecord } from './pedidos-payment-journal.schema';

type LeanJournal = PedidosPaymentJournalRecord & { _id?: unknown };

const RECEIPT_COUNTER_KIND = 'receipt';

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

function toDomain(record: LeanJournal): PedidosPaymentJournalEntry {
  return {
    id: record.id,
    reference: record.reference,
    businessId: record.businessId,
    orderId: record.orderId,
    orderCode: record.orderCode,
    orderVersion: record.orderVersion,
    direction: record.direction as PaymentJournalDirection,
    ...(record.outflow ? { outflow: record.outflow } : {}),
    ...(record.originalReference ? { originalReference: record.originalReference } : {}),
    ...(record.reason ? { reason: record.reason } : {}),
    instrument: record.instrument as OrderPaymentMethod,
    currency: record.currency,
    expectedAmount: record.expectedAmount,
    receivedAmount: record.receivedAmount,
    changeAmount: record.changeAmount,
    netAmount: record.netAmount,
    balanceAfter: record.balanceAfter,
    recipientName: record.recipientName,
    actorName: record.actorName,
    actorEmail: record.actorEmail,
    ...(record.authorizedBy !== undefined ? { authorizedBy: record.authorizedBy } : {}),
    cashCustodian: record.cashCustodian,
    idempotencyKey: record.idempotencyKey,
    idempotencyFingerprint: record.idempotencyFingerprint ?? '',
    createdAt: record.createdAt,
  };
}

@Injectable()
export class MongoPedidosPaymentJournalRepository extends PedidosPaymentJournalRepository implements OnModuleInit {
  constructor(
    @InjectModel(PedidosPaymentJournalRecord.name) private readonly model: Model<PedidosPaymentJournalRecord>,
    @InjectModel(PedidosOrderCounterRecord.name) private readonly counterModel: Model<PedidosOrderCounterRecord>,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([this.model.init(), this.counterModel.init()]);
  }

  async nextReference(businessId: string): Promise<string> {
    const counter = await this.counterModel
      .findOneAndUpdate(
        { businessId, kind: RECEIPT_COUNTER_KIND },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
      )
      .lean<PedidosOrderCounterRecord>();
    const seq = counter?.seq ?? 1;
    return `COB-${String(seq).padStart(4, '0')}`;
  }

  async findByBusinessId(businessId: string): Promise<PedidosPaymentJournalEntry[]> {
    const records = await this.model.find({ businessId }).sort({ createdAt: -1, id: -1 }).lean<LeanJournal[]>();
    return records.map(toDomain);
  }

  async findByOrderId(businessId: string, orderId: string): Promise<PedidosPaymentJournalEntry[]> {
    const records = await this.model.find({ businessId, orderId }).sort({ createdAt: -1, id: -1 }).lean<LeanJournal[]>();
    return records.map(toDomain);
  }

  async findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosPaymentJournalEntry | null> {
    const record = await this.model.findOne({ businessId, idempotencyKey }).lean<LeanJournal>();
    return record ? toDomain(record) : null;
  }

  async insert(entry: PedidosPaymentJournalEntry): Promise<PedidosPaymentJournalEntry> {
    try {
      const created = await this.model.create({ ...entry });
      return toDomain(created.toObject() as LeanJournal);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const existing = await this.findByIdempotencyKey(entry.businessId, entry.idempotencyKey);
        if (existing) {
          if (existing.idempotencyFingerprint === entry.idempotencyFingerprint) return existing;
          throw new PedidosIdempotencyConflictError();
        }
      }
      throw error;
    }
  }
}
