import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ORDER_PAYMENT_METHODS, PAYMENT_JOURNAL_DIRECTIONS } from '../domain/order';

/** MongoDB document for an append-only Pedidos payment journal entry (`pedidos_payment_journal`). */
@Schema({ collection: 'pedidos_payment_journal', versionKey: false })
export class PedidosPaymentJournalRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: true })
  reference: string;

  @Prop({ type: String, required: true })
  businessId: string;

  @Prop({ type: String, required: true })
  orderId: string;

  @Prop({ type: String, required: true })
  orderCode: string;

  @Prop({ type: Number, required: true })
  orderVersion: number;

  @Prop({ type: String, required: true, enum: PAYMENT_JOURNAL_DIRECTIONS })
  direction: string;

  @Prop({ type: String, enum: ['reversal', 'refund'] })
  outflow?: 'reversal' | 'refund';

  @Prop({ type: String })
  originalReference?: string;

  @Prop({ type: String })
  reason?: string;

  @Prop({ type: String, required: true, enum: ORDER_PAYMENT_METHODS })
  instrument: string;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: Number, required: true })
  expectedAmount: number;

  @Prop({ type: Number, required: true })
  receivedAmount: number;

  @Prop({ type: Number, required: true })
  changeAmount: number;

  @Prop({ type: Number, required: true })
  netAmount: number;

  @Prop({ type: Number, required: true })
  balanceAfter: number;

  @Prop({ type: String, required: true })
  recipientName: string;

  @Prop({ type: String, required: true })
  actorName: string;

  @Prop({ type: String, required: true })
  actorEmail: string;

  @Prop({ type: String, required: false })
  authorizedBy?: string;

  @Prop({ type: String, required: true })
  cashCustodian: string;

  @Prop({ type: String, required: true })
  idempotencyKey: string;

  @Prop({ type: String, required: false, default: '' })
  idempotencyFingerprint: string;

  @Prop({ type: Date, required: true })
  createdAt: Date;
}

export const PedidosPaymentJournalSchema = SchemaFactory.createForClass(PedidosPaymentJournalRecord);

PedidosPaymentJournalSchema.index({ businessId: 1, id: 1 }, { unique: true });
PedidosPaymentJournalSchema.index({ businessId: 1, reference: 1 }, { unique: true });
PedidosPaymentJournalSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true });
PedidosPaymentJournalSchema.index({ businessId: 1, orderId: 1, createdAt: -1 });
PedidosPaymentJournalSchema.index({ businessId: 1, createdAt: -1 });
