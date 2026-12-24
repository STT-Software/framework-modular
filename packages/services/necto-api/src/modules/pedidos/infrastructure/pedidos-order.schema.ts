import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type OrderWorkflow,
  CANCELLATION_CAUSES,
  DELIVERY_FAILURE_MOTIVES,
  DELIVERY_FAILURE_OUTCOMES,
  INCIDENT_RESOLUTIONS,
  INCIDENT_STATUSES,
  type IncidentResolution,
  type IncidentStatus,
  type OrderAddress,
  ORDER_ACTOR_ROLES,
  ORDER_CHANNELS,
  ORDER_MODALITIES,
  ORDER_PAYMENT_METHODS,
  ORDER_STAGES,
  REFUND_STATUSES,
  RETURN_STATUSES,
} from '../domain/order';

@Schema({ _id: false })
export class OrderItemRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: false })
  productId?: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: false })
  variant?: string;

  @Prop({ type: Number, required: true })
  quantity: number;

  @Prop({ type: Number, required: true })
  unitPrice: number;

  @Prop({ type: String, required: false })
  image?: string;
}
const OrderItemSchema = SchemaFactory.createForClass(OrderItemRecord);

@Schema({ _id: false })
export class OrderExtraChargeRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: true })
  label: string;

  @Prop({ type: Number, required: true })
  amount: number;
}
const OrderExtraChargeSchema = SchemaFactory.createForClass(OrderExtraChargeRecord);

@Schema({ _id: false })
export class OrderAddressRecord {
  @Prop({ type: String, required: true })
  street: string;

  @Prop({ type: String, required: false })
  neighborhood?: string;

  @Prop({ type: String, required: false })
  reference?: string;

  @Prop({ type: String, required: false })
  department?: string;

  @Prop({ type: String, required: false })
  city?: string;

  @Prop({ type: String, required: false })
  notes?: string;
}
export const OrderAddressSchema = SchemaFactory.createForClass(OrderAddressRecord);

@Schema({ _id: false })
export class OrderPaymentClosingRecord {
  @Prop({ type: String, required: true })
  receiptReference: string;

  @Prop({ type: Number, required: true })
  expectedAmount: number;

  @Prop({ type: Number, required: true })
  receivedAmount: number;

  @Prop({ type: Number, required: true })
  changeAmount: number;

  @Prop({ type: Number, required: true })
  balance: number;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: String, required: true })
  recipientName: string;

  @Prop({ type: String, required: true })
  closedBy: string;

  @Prop({ type: String, required: false })
  authorizedBy?: string;

  @Prop({ type: String, required: true })
  cashCustodian: string;

  @Prop({ type: Date, required: true })
  closedAt: Date;

  @Prop({ type: String, required: false })
  idempotencyKey?: string;
}
const OrderPaymentClosingSchema = SchemaFactory.createForClass(OrderPaymentClosingRecord);

@Schema({ _id: false })
export class OrderCancellationRecord {
  @Prop({ type: String, required: true, enum: CANCELLATION_CAUSES })
  cause: string;

  @Prop({ type: String, required: true })
  reason: string;

  @Prop({ type: String, required: true })
  cancelledBy: string;

  @Prop({ type: Date, required: true })
  cancelledAt: Date;

  @Prop({ type: String, required: true, enum: REFUND_STATUSES })
  refundStatus: string;
}
const OrderCancellationSchema = SchemaFactory.createForClass(OrderCancellationRecord);

@Schema({ _id: false })
export class OrderDeliveryAttemptRecord {
  @Prop({ type: String, enum: INCIDENT_STATUSES })
  status?: IncidentStatus;

  @Prop({ type: Date })
  openedAt?: Date;

  @Prop({ type: String, enum: INCIDENT_RESOLUTIONS })
  resolution?: IncidentResolution;

  @Prop({ type: String })
  resolutionNotes?: string;

  @Prop({ type: String })
  recipientName?: string;

  @Prop({ type: String })
  recipientPhone?: string;

  @Prop({ type: String })
  retryDate?: string;

  @Prop({ type: String })
  newAddress?: string;

  @Prop({ type: String })
  newCity?: string;

  @Prop({ type: Date })
  resolvedAt?: Date;

  @Prop({ type: String })
  resolvedBy?: string;

  @Prop({ type: String })
  trackingNumber?: string;

  @Prop({ type: String })
  carrier?: string;

  @Prop({ type: OrderAddressSchema })
  destination?: OrderAddress;

  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: Number, required: true })
  attemptNumber: number;

  @Prop({ type: String, required: true, enum: DELIVERY_FAILURE_MOTIVES })
  motive: string;

  @Prop({ type: String, required: true })
  motiveLabel: string;

  @Prop({ type: String, required: false })
  detail?: string;

  @Prop({ type: String, required: true, enum: DELIVERY_FAILURE_OUTCOMES })
  outcome: string;

  @Prop({ type: String, required: true, enum: RETURN_STATUSES })
  returnStatus: string;

  @Prop({ type: Number, required: false })
  unitsSent?: number;

  @Prop({ type: Number, required: false })
  unitsRecovered?: number;

  @Prop({ type: Number, required: false })
  unitsMissing?: number;

  @Prop({ type: String, required: false })
  evidence?: string;

  @Prop({ type: String, required: true })
  actor: string;

  @Prop({ type: Date, required: true })
  at: Date;
}
const OrderDeliveryAttemptSchema = SchemaFactory.createForClass(OrderDeliveryAttemptRecord);

@Schema({ _id: false })
export class OrderStatusHistoryEntryRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: false, enum: ORDER_STAGES })
  fromStage?: string;

  @Prop({ type: String, required: true, enum: ORDER_STAGES })
  stage: string;

  @Prop({ type: String, required: true })
  label: string;

  @Prop({ type: Date, required: true })
  at: Date;

  @Prop({ type: String, required: true })
  operator: string;

  @Prop({ type: String, required: false })
  actorId?: string;

  @Prop({ type: String, required: false, enum: ORDER_ACTOR_ROLES })
  role?: string;

  @Prop({ type: String, required: false })
  note?: string;
}
const OrderStatusHistoryEntrySchema = SchemaFactory.createForClass(OrderStatusHistoryEntryRecord);

@Schema({ _id: false })
export class OrderOperatorTrailEntryRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: true })
  operator: string;

  @Prop({ type: String, required: false })
  actorId?: string;

  @Prop({ type: String, required: true })
  action: string;

  @Prop({ type: Date, required: true })
  at: Date;
}
const OrderOperatorTrailEntrySchema = SchemaFactory.createForClass(OrderOperatorTrailEntryRecord);

@Schema({ _id: false })
class OrderWorkflowRecord implements OrderWorkflow {
  @Prop({ type: String, required: true }) mode: OrderWorkflow['mode'];
  @Prop({ type: Boolean, required: true }) highFreight: boolean;
  @Prop({ type: Boolean, required: true }) requireTransferReceipt: boolean;
  @Prop({ type: Number, required: true }) confirmationMinutes: number;
  @Prop({ type: String, required: true }) expiryAction: OrderWorkflow['expiryAction'];
  @Prop({ type: Number, required: true }) preparationMinutes: number;
  @Prop({ type: Number, required: true }) urgencyThresholdMinutes: number;
  @Prop({ type: Date, default: null }) dueAt: Date | null;
}
const OrderWorkflowSchema = SchemaFactory.createForClass(OrderWorkflowRecord);

/** MongoDB document for an operational Pedidos order (`pedidos_orders`). */
@Schema({ collection: 'pedidos_orders', versionKey: false })
export class PedidosOrderRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: true })
  businessId: string;

  @Prop({ type: String, required: true })
  code: string;

  @Prop({ type: Number, required: true, default: 1 })
  version: number;

  @Prop({ type: Number, required: true })
  configVersion: number;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: String, required: true })
  customerName: string;

  @Prop({ type: String, required: true })
  customerPhone: string;

  @Prop({ type: String, required: true })
  normalizedPhone: string;

  @Prop({ type: [OrderItemSchema], default: [] })
  items: OrderItemRecord[];

  @Prop({ type: [OrderExtraChargeSchema], default: [] })
  extraCharges: OrderExtraChargeRecord[];

  @Prop({ type: Number, required: true, default: 0 })
  shippingFee: number;

  @Prop({ type: Number, required: true })
  subtotal: number;

  @Prop({ type: Number, required: true })
  total: number;

  @Prop({ type: String, required: true, enum: ORDER_MODALITIES })
  modality: string;

  @Prop({ type: String, required: false })
  table?: string;

  @Prop({ type: OrderAddressSchema, required: false })
  address?: OrderAddressRecord;

  @Prop({ type: String, required: false })
  carrier?: string;

  @Prop({ type: String, required: false })
  courierName?: string;

  @Prop({ type: String, required: false })
  trackingNumber?: string;

  @Prop({ type: String, required: true, enum: ORDER_PAYMENT_METHODS })
  paymentMethod: string;

  @Prop({ type: Boolean, required: true, default: false })
  paid: boolean;

  @Prop({ type: Number, required: false })
  paidWith?: number;

  @Prop({ type: OrderPaymentClosingSchema, required: false })
  paymentClosing?: OrderPaymentClosingRecord;

  @Prop({ type: String, required: true, enum: ORDER_CHANNELS })
  channel: string;

  @Prop({ type: String })
  conversationId?: string;

  @Prop({ type: String })
  receiptId?: string;

  @Prop({ type: String, required: true, enum: ORDER_STAGES })
  stage: string;

  @Prop({ type: Date, default: null })
  scheduledFor: Date | null;

  @Prop({ type: OrderWorkflowSchema })
  workflow?: OrderWorkflowRecord;

  @Prop({ type: Boolean, required: true, default: false })
  urgent: boolean;

  @Prop({ type: String, required: false })
  notes?: string;

  @Prop({ type: OrderCancellationSchema, required: false })
  cancellation?: OrderCancellationRecord;

  @Prop({ type: [OrderDeliveryAttemptSchema], default: [] })
  deliveryAttempts: OrderDeliveryAttemptRecord[];

  @Prop({ type: [OrderStatusHistoryEntrySchema], default: [] })
  statusHistory: OrderStatusHistoryEntryRecord[];

  @Prop({ type: [OrderOperatorTrailEntrySchema], default: [] })
  operatorTrail: OrderOperatorTrailEntryRecord[];

  @Prop({ type: Date, required: false })
  deliveredAt?: Date;

  @Prop({ type: Date, required: true })
  createdAt: Date;

  @Prop({ type: Date, required: true })
  updatedAt: Date;

  @Prop({ type: String, required: false })
  idempotencyKey?: string;

  @Prop({ type: String, required: false })
  idempotencyFingerprint?: string;
}

export const PedidosOrderSchema = SchemaFactory.createForClass(PedidosOrderRecord);

PedidosOrderSchema.index({ businessId: 1, id: 1 }, { unique: true });
PedidosOrderSchema.index({ businessId: 1, code: 1 }, { unique: true });
PedidosOrderSchema.index(
  { businessId: 1, receiptId: 1 },
  { unique: true, partialFilterExpression: { receiptId: { $type: 'string' } } },
);
PedidosOrderSchema.index(
  { businessId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);
PedidosOrderSchema.index({ businessId: 1, 'deliveryAttempts.id': 1 });
PedidosOrderSchema.index({ businessId: 1, createdAt: -1 });
PedidosOrderSchema.index(
  { scheduledFor: 1, id: 1 },
  { partialFilterExpression: { scheduledFor: { $type: 'date' } } },
);
PedidosOrderSchema.index(
  { 'workflow.dueAt': 1, id: 1 },
  { partialFilterExpression: { stage: 'new', 'workflow.expiryAction': 'auto_cancel', 'workflow.dueAt': { $type: 'date' } } },
);
PedidosOrderSchema.index({ businessId: 1, stage: 1, updatedAt: -1 });

/** Per-business atomic sequence counter for Pedidos order codes and payment receipt references. */
@Schema({ collection: 'pedidos_order_counters', versionKey: false })
export class PedidosOrderCounterRecord {
  @Prop({ type: String, required: true })
  businessId: string;

  @Prop({ type: String, required: true })
  kind: string;

  @Prop({ type: Number, required: true, default: 0 })
  seq: number;
}

export const PedidosOrderCounterSchema = SchemaFactory.createForClass(PedidosOrderCounterRecord);

PedidosOrderCounterSchema.index({ businessId: 1, kind: 1 }, { unique: true });
