import type { ConfirmationExpiryAction, ConfirmationMode, OperatorStage } from './catalog';

export const ORDER_STAGES = [
  'new',
  'confirmed',
  'preparing',
  'ready',
  'in_transit',
  'delivered',
  'cancelled',
] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

export const TERMINAL_ORDER_STAGES: readonly OrderStage[] = ['delivered', 'cancelled'];

export const ORDER_MODALITIES = ['delivery', 'pickup', 'on_site'] as const;
export type OrderModality = (typeof ORDER_MODALITIES)[number];

export const ORDER_PAYMENT_METHODS = ['cash', 'transfer', 'card', 'cod'] as const;
export type OrderPaymentMethod = (typeof ORDER_PAYMENT_METHODS)[number];

export const ORDER_CHANNELS = ['whatsapp', 'operator', 'storefront'] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const CANCELLATION_CAUSES = [
  'customer_request',
  'unavailable',
  'capture_error',
  'undeliverable',
  'other',
] as const;
export type CancellationCause = (typeof CANCELLATION_CAUSES)[number];

export const DELIVERY_FAILURE_MOTIVES = [
  'no_answer',
  'wrong_address',
  'rejected',
  'incomplete_info',
  'other',
] as const;
export type DeliveryFailureMotive = (typeof DELIVERY_FAILURE_MOTIVES)[number];

export const DELIVERY_FAILURE_OUTCOMES = ['retry', 'cancel'] as const;
export type DeliveryFailureOutcome = (typeof DELIVERY_FAILURE_OUTCOMES)[number];

export const RETURN_STATUSES = [
  'pending_return',
  'returned_intact',
  'partial_return',
  'lost_or_destroyed',
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const REFUND_STATUSES = ['none', 'pending', 'refunded'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const PAYMENT_JOURNAL_DIRECTIONS = ['in', 'out'] as const;
export type PaymentJournalDirection = (typeof PAYMENT_JOURNAL_DIRECTIONS)[number];

export const ORDER_ACTOR_ROLES = ['admin', 'operator'] as const;
export type OrderActorRole = (typeof ORDER_ACTOR_ROLES)[number];

export interface OrderActor {
  id?: string;
  name: string;
  email: string;
  role: OrderActorRole;
  stages: readonly OperatorStage[];
  canCollectCash: boolean;
}

export interface OrderItem {
  id: string;
  productId?: string;
  name: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  image?: string;
}

export interface OrderExtraCharge {
  id: string;
  label: string;
  amount: number;
}

export interface OrderAddress {
  street: string;
  neighborhood?: string;
  reference?: string;
  department?: string;
  city?: string;
  notes?: string;
}

export interface OrderPaymentClosing {
  receiptReference: string;
  expectedAmount: number;
  receivedAmount: number;
  changeAmount: number;
  balance: number;
  currency: string;
  recipientName: string;
  closedBy: string;
  authorizedBy?: string;
  cashCustodian: string;
  closedAt: Date;
  idempotencyKey?: string;
}

export interface OrderCancellation {
  cause: CancellationCause;
  reason: string;
  cancelledBy: string;
  cancelledAt: Date;
  refundStatus: RefundStatus;
}

export const INCIDENT_STATUSES = ['pending', 'open', 'waiting', 'rejected', 'resolved'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
export const INCIDENT_RESOLUTIONS = ['tomorrow', 'date', 'same_address', 'new_address', 'change_city'] as const;
export type IncidentResolution = (typeof INCIDENT_RESOLUTIONS)[number];

export interface OrderDeliveryAttempt {
  status: IncidentStatus;
  openedAt?: Date;
  resolution?: IncidentResolution;
  resolutionNotes?: string;
  recipientName?: string;
  recipientPhone?: string;
  retryDate?: string;
  newAddress?: string;
  newCity?: string;
  resolvedAt?: Date;
  resolvedBy?: string;
  trackingNumber?: string;
  carrier?: string;
  destination?: OrderAddress;
  id: string;
  attemptNumber: number;
  motive: DeliveryFailureMotive;
  motiveLabel: string;
  detail?: string;
  outcome: DeliveryFailureOutcome;
  returnStatus: ReturnStatus;
  unitsSent?: number;
  unitsRecovered?: number;
  unitsMissing?: number;
  evidence?: string;
  actor: string;
  at: Date;
}

export interface OrderStatusHistoryEntry {
  id: string;
  fromStage?: OrderStage;
  stage: OrderStage;
  label: string;
  at: Date;
  operator: string;
  actorId?: string;
  role?: OrderActorRole;
  note?: string;
}

export interface OrderOperatorTrailEntry {
  id: string;
  operator: string;
  actorId?: string;
  action: string;
  at: Date;
}

/** Operational order persisted per business in `pedidos_orders`. */
export interface OrderWorkflow {
  mode: ConfirmationMode;
  highFreight: boolean;
  requireTransferReceipt: boolean;
  confirmationMinutes: number;
  expiryAction: ConfirmationExpiryAction;
  preparationMinutes: number;
  urgencyThresholdMinutes: number;
  dueAt: Date | null;
}

export interface PedidosOrder {
  workflow?: OrderWorkflow;
  id: string;
  businessId: string;
  code: string;
  version: number;
  configVersion: number;
  currency: string;
  customerName: string;
  customerPhone: string;
  normalizedPhone: string;
  items: OrderItem[];
  extraCharges: OrderExtraCharge[];
  shippingFee: number;
  subtotal: number;
  total: number;
  modality: OrderModality;
  table?: string;
  address?: OrderAddress;
  carrier?: string;
  courierName?: string;
  trackingNumber?: string;
  paymentMethod: OrderPaymentMethod;
  paid: boolean;
  paidWith?: number;
  paymentClosing?: OrderPaymentClosing;
  channel: OrderChannel;
  conversationId?: string;
  receiptId?: string;
  stage: OrderStage;
  scheduledFor: Date | null;
  urgent: boolean;
  notes?: string;
  cancellation?: OrderCancellation;
  deliveryAttempts: OrderDeliveryAttempt[];
  statusHistory: OrderStatusHistoryEntry[];
  operatorTrail: OrderOperatorTrailEntry[];
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  idempotencyKey?: string;
  idempotencyFingerprint?: string;
}

/** Reusable customer delivery address persisted per business in `pedidos_customer_addresses`. */
export interface PedidosCustomerAddress {
  id: string;
  businessId: string;
  phone: string;
  normalizedPhone: string;
  customerName: string;
  address: OrderAddress;
  normalizedStreet: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Append-only payment receipt and cash closing entry persisted in `pedidos_payment_journal`. */
export interface PedidosPaymentJournalEntry {
  id: string;
  reference: string;
  businessId: string;
  orderId: string;
  orderCode: string;
  orderVersion: number;
  direction: PaymentJournalDirection;
  outflow?: 'reversal' | 'refund';
  originalReference?: string;
  reason?: string;
  instrument: OrderPaymentMethod;
  currency: string;
  expectedAmount: number;
  receivedAmount: number;
  changeAmount: number;
  netAmount: number;
  balanceAfter: number;
  recipientName: string;
  actorName: string;
  actorEmail: string;
  authorizedBy?: string;
  cashCustodian: string;
  idempotencyKey: string;
  idempotencyFingerprint: string;
  createdAt: Date;
}
