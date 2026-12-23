import { randomUUID } from 'node:crypto';
import { fromCents, moneyDifference, roundMoney, toCents } from './money';
import type {
  CancellationStage,
  OperatorStage,
  OutOfHoursPolicy,
  PaymentMethodId,
  PedidosModality,
  ShippingPricingMode,
} from './catalog';
import {
  InvalidOrderTransitionError,
  InvalidPedidosDataError,
  PedidosOperationForbiddenError,
  PedidosOutOfHoursError,
} from './errors';
import {
  CANCELLATION_CAUSES,
  DELIVERY_FAILURE_MOTIVES,
  DELIVERY_FAILURE_OUTCOMES,
  ORDER_CHANNELS,
  ORDER_MODALITIES,
  ORDER_PAYMENT_METHODS,
  ORDER_STAGES,
  RETURN_STATUSES,
  TERMINAL_ORDER_STAGES,
  type CancellationCause,
  type DeliveryFailureMotive,
  type DeliveryFailureOutcome,
  type OrderActor,
  type OrderAddress,
  type OrderChannel,
  type OrderDeliveryAttempt,
  type OrderExtraCharge,
  type OrderItem,
  type OrderModality,
  type OrderOperatorTrailEntry,
  type OrderPaymentClosing,
  type OrderPaymentMethod,
  type OrderStage,
  type OrderWorkflow,
  type OrderStatusHistoryEntry,
  type PedidosCustomerAddress,
  type PedidosOrder,
  type PedidosPaymentJournalEntry,
  type ReturnStatus,
} from './order';

export type OrderIdGenerator = () => string;

export interface OrderTotals {
  subtotal: number;
  extrasTotal: number;
  shippingFee: number;
  total: number;
}

export interface CreateOrderItemInput {
  id?: string;
  productId?: string;
  name: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  image?: string;
}

export interface CreateOrderExtraChargeInput {
  id?: string;
  label: string;
  amount: number;
}

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  items: readonly CreateOrderItemInput[];
  extraCharges?: readonly CreateOrderExtraChargeInput[];
  shippingFee?: number;
  modality: string;
  table?: string;
  address?: OrderAddress;
  carrier?: string;
  courierName?: string;
  trackingNumber?: string;
  paymentMethod: string;
  paid?: boolean;
  paidWith?: number;
  channel?: string;
  scheduledFor?: Date | null;
  urgent?: boolean;
  notes?: string;
  confirmOnCreate?: boolean;
}

export interface WorkflowPolicy extends Omit<OrderWorkflow, 'highFreight' | 'dueAt'> {
  riskThresholdActive: boolean;
  maxShippingCostRisk: number;
}

export interface OrderCreationPolicy {
  workflow?: WorkflowPolicy;
  modalities: readonly PedidosModality[];
  allowedPaymentMethods: readonly OrderPaymentMethod[];
  shippingPricingMode: ShippingPricingMode;
  flatShippingFee: number;
  freeShippingThreshold: number;
  minimumOrderActive: boolean;
  minimumOrderAmount: number;
  outOfHoursPolicy: OutOfHoursPolicy;
  outOfHoursAutoReply: boolean;
  outOfHoursMessage: string;
  openNow: boolean;
}

export interface TransitionOrderPolicy {
  requirePrepaymentBeforePrep?: boolean;
}

export interface CancelOrderPolicy {
  cancellationLimit?: CancellationStage;
}

export interface CreateOrderContext {
  businessId: string;
  code: string;
  configVersion: number;
  currency: string;
  actor: OrderActor;
  policy?: OrderCreationPolicy;
  idempotencyKey?: string;
  idempotencyFingerprint?: string;
}

export interface UpdateOrderLogisticsInput {
  carrier?: string | null;
  courierName?: string | null;
  trackingNumber?: string | null;
}

export interface RecordDeliveryFailureInput {
  motive: string;
  detail?: string;
  outcome: string;
  returnStatus?: string;
  unitsSent?: number;
  unitsRecovered?: number;
  unitsMissing?: number;
  evidence?: string;
}

export interface CloseOrderDeliveryInput {
  receivedAmount?: number;
  recipientName?: string;
  cashCustodian?: string;
  note?: string;
}

export interface RecordOrderPaymentInput {
  refund?: boolean;
  paid: boolean;
  paymentMethod?: string;
  receivedAmount?: number;
  cashCustodian?: string;
  note?: string;
}

export interface CancelOrderInput {
  cause: string;
  reason?: string;
}

export interface UpsertCustomerAddressInput {
  phone: string;
  customerName: string;
  address: OrderAddress;
}

export interface IdempotencyMeta {
  key: string;
  fingerprint: string;
}

const STAGE_LABELS: Readonly<Record<OrderStage, string>> = {
  new: 'Order created',
  confirmed: 'Order confirmed',
  preparing: 'Order in preparation',
  ready: 'Order ready',
  in_transit: 'Order dispatched',
  delivered: 'Order delivered',
  cancelled: 'Order cancelled',
};

const MOTIVE_LABELS: Readonly<Record<DeliveryFailureMotive, string>> = {
  no_answer: 'Customer did not answer',
  wrong_address: 'Wrong or unreachable address',
  rejected: 'Customer rejected delivery',
  incomplete_info: 'Incomplete delivery information',
  other: 'Other delivery issue',
};

const CANCELLATION_LABELS: Readonly<Record<CancellationCause, string>> = {
  customer_request: 'Customer requested cancellation',
  unavailable: 'Item or service unavailable',
  capture_error: 'Order capture error',
  undeliverable: 'Order could not be delivered',
  other: 'Other cancellation reason',
};

function addError(errors: Record<string, string[]>, field: string, message: string): void {
  (errors[field] ??= []).push(message);
}

function hasErrors(errors: Record<string, string[]>): boolean {
  return Object.keys(errors).length > 0;
}

function optionalTrimmed(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeAddress(address: OrderAddress): OrderAddress {
  const street = address.street.trim();
  const neighborhood = optionalTrimmed(address.neighborhood);
  const reference = optionalTrimmed(address.reference);
  const department = optionalTrimmed(address.department);
  const city = optionalTrimmed(address.city);
  const notes = optionalTrimmed(address.notes);
  return {
    street,
    ...(neighborhood !== undefined ? { neighborhood } : {}),
    ...(reference !== undefined ? { reference } : {}),
    ...(department !== undefined ? { department } : {}),
    ...(city !== undefined ? { city } : {}),
    ...(notes !== undefined ? { notes } : {}),
  };
}

/** Strips every non-digit character from a phone number for lookup and deduplication. */
export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** Canonical street representation for customer address deduplication. */
export function normalizeStreetKey(street: string): string {
  return street.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isTerminalOrderStage(stage: OrderStage): boolean {
  return TERMINAL_ORDER_STAGES.includes(stage);
}

export function canActorHandleStage(actor: OrderActor, stage: OperatorStage): boolean {
  return actor.role === 'admin' || actor.stages.includes(stage);
}

export function requireActorStage(actor: OrderActor, stage: OperatorStage, message: string): void {
  if (!canActorHandleStage(actor, stage)) {
    throw new PedidosOperationForbiddenError(message);
  }
}

const CONFIG_TO_ORDER_PAYMENT_METHOD: Readonly<Record<PaymentMethodId, OrderPaymentMethod>> = {
  cash_on_delivery: 'cod',
  bank_transfer: 'transfer',
  payment_link: 'card',
  in_store: 'cash',
};

/** Maps configuration payment methods to operational order payment methods without duplicates. */
export function mapConfigPaymentMethodsToOrderMethods(methods: readonly PaymentMethodId[]): OrderPaymentMethod[] {
  const allowed: OrderPaymentMethod[] = [];
  for (const method of methods) {
    const mapped = CONFIG_TO_ORDER_PAYMENT_METHOD[method];
    if (mapped && !allowed.includes(mapped)) {
      allowed.push(mapped);
    }
  }
  return allowed;
}

function requireAdmin(actor: OrderActor, message: string): void {
  if (actor.role !== 'admin') {
    throw new PedidosOperationForbiddenError(message);
  }
}

export function canActorCollectCash(actor: OrderActor): boolean {
  return actor.role === 'admin' || actor.canCollectCash === true;
}

export function requireCashPermission(actor: OrderActor, message: string): void {
  if (!canActorCollectCash(actor)) {
    throw new PedidosOperationForbiddenError(message);
  }
}

/**
 * Authoritative server-side recalculation of order totals.
 * Shipping fee is forced to 0 when modality is not `delivery`; total is clamped to >= 0.
 */
export function computeOrderTotals(
  items: readonly Pick<OrderItem, 'quantity' | 'unitPrice'>[],
  extraCharges: readonly Pick<OrderExtraCharge, 'amount'>[],
  modality: OrderModality,
  shippingFee: number | undefined,
  policy?: OrderCreationPolicy,
): OrderTotals {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * toCents(item.unitPrice), 0);
  const extrasTotal = extraCharges.reduce((sum, charge) => sum + toCents(charge.amount), 0);
  const merchandise = subtotal + extrasTotal;
  let shipping = 0;
  if (modality === 'delivery') {
    if (policy?.minimumOrderActive && merchandise < toCents(policy.minimumOrderAmount)) {
      throw new InvalidPedidosDataError({ total: ['below-minimum-order'] });
    }
    const free = policy?.shippingPricingMode === 'free_from' && merchandise >= toCents(policy.freeShippingThreshold);
    const defaultFee = policy?.shippingPricingMode === 'fixed' || policy?.shippingPricingMode === 'free_from'
      ? policy.flatShippingFee
      : 0;
    if (!free) shipping = toCents(Math.max(0, shippingFee ?? defaultFee));
  }
  return {
    subtotal: fromCents(subtotal),
    extrasTotal: fromCents(extrasTotal),
    shippingFee: fromCents(shipping),
    total: fromCents(Math.max(0, merchandise + shipping)),
  };
}

function buildStatusEntry(
  ids: OrderIdGenerator,
  params: {
    fromStage?: OrderStage;
    stage: OrderStage;
    label?: string;
    at: Date;
    actor: OrderActor;
    note?: string;
  },
): OrderStatusHistoryEntry {
  const note = optionalTrimmed(params.note);
  return {
    id: ids(),
    ...(params.fromStage !== undefined ? { fromStage: params.fromStage } : {}),
    stage: params.stage,
    label: params.label ?? STAGE_LABELS[params.stage],
    at: params.at,
    operator: params.actor.name,
    ...(params.actor.id !== undefined ? { actorId: params.actor.id } : {}),
    role: params.actor.role,
    ...(note !== undefined ? { note } : {}),
  };
}

export function buildTrailEntry(
  ids: OrderIdGenerator,
  actor: OrderActor,
  action: string,
  at: Date,
): OrderOperatorTrailEntry {
  return {
    id: ids(),
    operator: actor.name,
    ...(actor.id !== undefined ? { actorId: actor.id } : {}),
    action,
    at,
  };
}

/** Validates and constructs a reusable customer delivery address entity. */
export function buildCustomerAddress(
  businessId: string,
  input: UpsertCustomerAddressInput,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
): PedidosCustomerAddress {
  const errors: Record<string, string[]> = {};
  const customerName = typeof input.customerName === 'string' ? input.customerName.trim() : '';
  if (customerName.length < 2) {
    addError(errors, 'customerName', 'customerName must be at least 2 characters');
  }
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const normalizedPhone = normalizePhoneDigits(phone);
  if (normalizedPhone.length < 7) {
    addError(errors, 'phone', 'phone must contain at least 7 digits');
  }
  const street = typeof input.address?.street === 'string' ? input.address.street.trim() : '';
  if (street.length === 0) {
    addError(errors, 'address.street', 'street is required');
  }
  if (hasErrors(errors)) {
    throw new InvalidPedidosDataError(errors);
  }
  const normalizedAddr = normalizeAddress(input.address);
  return {
    id: ids(),
    businessId,
    phone,
    normalizedPhone,
    customerName,
    address: normalizedAddr,
    normalizedStreet: normalizeStreetKey(normalizedAddr.street),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Validates input, recalculates totals server-side, and creates a new operational order.
 * Immediate orders follow the published confirmation rules. Scheduled orders wait for activation.
 */
export function createOrder(
  context: CreateOrderContext,
  input: CreateOrderInput,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
): PedidosOrder {
  requireActorStage(context.actor, 'confirmation', 'Confirmation permission is required to create an order');
  if (input.paid) requireCashPermission(context.actor, 'Creating a paid order requires explicit cash permission');
  const errors: Record<string, string[]> = {};

  const customerName = typeof input.customerName === 'string' ? input.customerName.trim() : '';
  if (customerName.length < 2) {
    addError(errors, 'customerName', 'customerName must be at least 2 characters');
  }

  const customerPhone = typeof input.customerPhone === 'string' ? input.customerPhone.trim() : '';
  const normalizedPhone = normalizePhoneDigits(customerPhone);
  if (normalizedPhone.length < 7) {
    addError(errors, 'customerPhone', 'customerPhone must contain at least 7 digits');
  }

  const modalityValid = (ORDER_MODALITIES as readonly string[]).includes(input.modality);
  if (!modalityValid) {
    addError(errors, 'modality', `modality must be one of: ${ORDER_MODALITIES.join(', ')}`);
  } else if (context.policy && !context.policy.modalities.includes(input.modality as PedidosModality)) {
    addError(errors, 'modality', `Modality "${input.modality}" is not enabled for this business`);
  }
  const modality = input.modality as OrderModality;

  if (modalityValid && modality === 'delivery') {
    const street = typeof input.address?.street === 'string' ? input.address.street.trim() : '';
    if (street.length === 0) {
      addError(errors, 'address.street', 'Delivery orders require a street address');
    }
  }

  const items: OrderItem[] = [];
  if (!Array.isArray(input.items) || input.items.length === 0) {
    addError(errors, 'items', 'At least one item is required');
  } else {
    input.items.forEach((raw, index) => {
      const name = typeof raw.name === 'string' ? raw.name.trim() : '';
      if (name.length === 0) {
        addError(errors, `items.${index}.name`, 'Item name is required');
      }
      if (
        typeof raw.quantity !== 'number' ||
        !Number.isFinite(raw.quantity) ||
        !Number.isInteger(raw.quantity) ||
        raw.quantity < 1
      ) {
        addError(errors, `items.${index}.quantity`, 'Item quantity must be an integer >= 1');
      }
      if (typeof raw.unitPrice !== 'number' || !Number.isFinite(raw.unitPrice) || raw.unitPrice < 0) {
        addError(errors, `items.${index}.unitPrice`, 'Item unitPrice must be a number >= 0');
      }
      const productId = optionalTrimmed(raw.productId);
      const variant = optionalTrimmed(raw.variant);
      const image = optionalTrimmed(raw.image);
      items.push({
        id: optionalTrimmed(raw.id) ?? ids(),
        ...(productId !== undefined ? { productId } : {}),
        name,
        ...(variant !== undefined ? { variant } : {}),
        quantity: raw.quantity,
        unitPrice: Number.isFinite(raw.unitPrice) ? roundMoney(raw.unitPrice) : 0,
        ...(image !== undefined ? { image } : {}),
      });
    });
  }

  const extraCharges: OrderExtraCharge[] = [];
  if (input.extraCharges !== undefined) {
    if (!Array.isArray(input.extraCharges)) {
      addError(errors, 'extraCharges', 'extraCharges must be a list');
    } else {
      input.extraCharges.forEach((raw, index) => {
        const label = typeof raw.label === 'string' ? raw.label.trim() : '';
        if (label.length === 0) {
          addError(errors, `extraCharges.${index}.label`, 'Extra charge label is required');
        }
        if (typeof raw.amount !== 'number' || !Number.isFinite(raw.amount)) {
          addError(errors, `extraCharges.${index}.amount`, 'Extra charge amount must be a finite number');
        }
        extraCharges.push({
          id: optionalTrimmed(raw.id) ?? ids(),
          label,
          amount: Number.isFinite(raw.amount) ? roundMoney(raw.amount) : 0,
        });
      });
    }
  }

  const rawShippingFee = input.shippingFee ?? 0;
  if (typeof rawShippingFee !== 'number' || !Number.isFinite(rawShippingFee) || rawShippingFee < 0) {
    addError(errors, 'shippingFee', 'shippingFee must be a number >= 0');
  }

  const paymentMethodValid = (ORDER_PAYMENT_METHODS as readonly string[]).includes(input.paymentMethod);
  if (!paymentMethodValid) {
    addError(errors, 'paymentMethod', `paymentMethod must be one of: ${ORDER_PAYMENT_METHODS.join(', ')}`);
  } else if (
    context.policy &&
    !context.policy.allowedPaymentMethods.includes(input.paymentMethod as OrderPaymentMethod)
  ) {
    addError(errors, 'paymentMethod', `Payment method "${input.paymentMethod}" is not enabled for this business`);
  }
  const paymentMethod = input.paymentMethod as OrderPaymentMethod;

  const rawChannel = input.channel ?? 'operator';
  if (!(ORDER_CHANNELS as readonly string[]).includes(rawChannel)) {
    addError(errors, 'channel', `channel must be one of: ${ORDER_CHANNELS.join(', ')}`);
  }
  const channel = rawChannel as OrderChannel;

  if (input.paidWith !== undefined && input.paidWith !== null) {
    if (typeof input.paidWith !== 'number' || !Number.isFinite(input.paidWith) || input.paidWith < 0) {
      addError(errors, 'paidWith', 'paidWith must be a number >= 0');
    }
  }

  let scheduledFor: Date | null = null;
  if (input.scheduledFor !== undefined && input.scheduledFor !== null) {
    if (!(input.scheduledFor instanceof Date) || Number.isNaN(input.scheduledFor.getTime())) {
      addError(errors, 'scheduledFor', 'scheduledFor must be a valid date');
    } else if (input.scheduledFor.getTime() <= now.getTime()) {
      addError(errors, 'scheduledFor', 'scheduledFor must be a future date');
    } else {
      scheduledFor = input.scheduledFor;
    }
  }

  if (hasErrors(errors)) {
    throw new InvalidPedidosDataError(errors);
  }

  if (
    context.policy &&
    !context.policy.openNow &&
    context.policy.outOfHoursPolicy === 'reject' &&
    scheduledFor === null
  ) {
    throw new PedidosOutOfHoursError(
      context.policy.outOfHoursAutoReply ? context.policy.outOfHoursMessage : undefined,
    );
  }

  const totals = computeOrderTotals(items, extraCharges, modality, input.shippingFee, context.policy);
  const paidWith = input.paidWith == null ? undefined : roundMoney(input.paidWith);
  if (input.paid && paidWith !== undefined && toCents(paidWith) < toCents(totals.total)) {
    throw new InvalidPedidosDataError({ paidWith: [`paidWith must be at least ${totals.total}`] });
  }
  const rules = context.policy?.workflow;
  const workflow: OrderWorkflow | undefined = rules && {
    mode: rules.mode,
    highFreight: rules.mode !== 'manual' && modality === 'delivery' && rules.riskThresholdActive &&
      toCents(totals.shippingFee) > toCents(rules.maxShippingCostRisk),
    requireTransferReceipt: rules.requireTransferReceipt,
    confirmationMinutes: rules.confirmationMinutes,
    expiryAction: rules.expiryAction,
    preparationMinutes: rules.preparationMinutes,
    urgencyThresholdMinutes: rules.urgencyThresholdMinutes,
    dueAt: null,
  };
  const automatic = !scheduledFor && shouldAutoConfirm(workflow, paymentMethod);
  const confirmNow = input.confirmOnCreate && !scheduledFor && !workflow?.highFreight && !needsTransferReceipt(workflow, paymentMethod);
  const stage: OrderStage = automatic || confirmNow ? 'confirmed' : 'new';
  if (workflow && !scheduledFor && stage === 'new') workflow.dueAt = confirmationDeadline(workflow, now);

  const statusHistory: OrderStatusHistoryEntry[] = [
    buildStatusEntry(ids, { stage: 'new', at: now, actor: context.actor }),
  ];
  if (stage === 'confirmed') {
    statusHistory.push(
      buildStatusEntry(ids, { fromStage: 'new', stage: 'confirmed', at: now, actor: automatic ? SCHEDULER : context.actor }),
    );
  }

  const operatorTrail: OrderOperatorTrailEntry[] = [
    buildTrailEntry(ids, context.actor, confirmNow && !automatic ? 'Created and confirmed order' : 'Created order', now),
    ...(automatic ? [buildTrailEntry(ids, SCHEDULER, 'Automatically confirmed order', now)] : []),
  ];

  const table = modality === 'on_site' ? optionalTrimmed(input.table) : undefined;
  const address =
    input.address && input.address.street.trim().length > 0 ? normalizeAddress(input.address) : undefined;
  const carrier = optionalTrimmed(input.carrier);
  const courierName = optionalTrimmed(input.courierName);
  const trackingNumber = optionalTrimmed(input.trackingNumber);
  const notes = optionalTrimmed(input.notes);

  return {
    id: ids(),
    businessId: context.businessId,
    code: context.code,
    version: 1,
    configVersion: context.configVersion,
    currency: context.currency,
    customerName,
    customerPhone,
    normalizedPhone,
    items,
    extraCharges,
    shippingFee: totals.shippingFee,
    subtotal: totals.subtotal,
    total: totals.total,
    modality,
    ...(table !== undefined ? { table } : {}),
    ...(address !== undefined ? { address } : {}),
    ...(carrier !== undefined ? { carrier } : {}),
    ...(courierName !== undefined ? { courierName } : {}),
    ...(trackingNumber !== undefined ? { trackingNumber } : {}),
    paymentMethod,
    paid: Boolean(input.paid),
    ...(paidWith !== undefined ? { paidWith } : {}),
    channel,
    stage,
    scheduledFor,
    ...(workflow ? { workflow } : {}),
    urgent: Boolean(input.urgent),
    ...(notes !== undefined ? { notes } : {}),
    deliveryAttempts: [],
    statusHistory,
    operatorTrail,
    createdAt: now,
    updatedAt: now,
    ...(context.idempotencyKey !== undefined ? { idempotencyKey: context.idempotencyKey } : {}),
    ...(context.idempotencyFingerprint !== undefined ? { idempotencyFingerprint: context.idempotencyFingerprint } : {}),
  };
}

/**
 * Transitions an order along the strict operational state machine, enforcing modality rules and actor stage permissions.
 * All deliveries must go through `closeOrderDelivery`; retry (`in_transit -> ready`)
 * must go through `recordOrderDeliveryFailure`.
 */
export function transitionOrderStage(
  order: PedidosOrder,
  toStage: OrderStage,
  actor: OrderActor,
  now: Date,
  note?: string,
  ids: OrderIdGenerator = randomUUID,
  policy?: TransitionOrderPolicy,
): PedidosOrder {
  if (!(ORDER_STAGES as readonly string[]).includes(toStage)) {
    throw new InvalidPedidosDataError({ toStage: [`toStage must be one of: ${ORDER_STAGES.join(', ')}`] });
  }
  if (isTerminalOrderStage(order.stage)) {
    throw new InvalidOrderTransitionError(`Cannot transition order from terminal stage "${order.stage}"`);
  }

  if (order.scheduledFor) throw new InvalidOrderTransitionError('Activate the scheduled order before changing stage');
  if (confirmationExpired(order, now)) throw new InvalidOrderTransitionError('Confirmation deadline expired');

  let requiredStage: OperatorStage;

  if (order.stage === 'new' && toStage === 'confirmed') {
    requiredStage = 'confirmation';
  } else if (order.stage === 'confirmed' && toStage === 'preparing') {
    requiredStage = 'preparation';
  } else if (order.stage === 'preparing' && toStage === 'ready') {
    requiredStage = 'preparation';
  } else if (order.stage === 'ready' && toStage === 'in_transit') {
    if (order.modality !== 'delivery') {
      throw new InvalidOrderTransitionError('Only delivery orders can transition to in_transit');
    }
    requiredStage = 'dispatch';
  } else if (toStage === 'delivered') {
    throw new InvalidOrderTransitionError('All orders require delivery closing to be delivered');
  } else if (order.stage === 'in_transit' && toStage === 'ready') {
    throw new InvalidOrderTransitionError('Returning an in-transit order to ready requires recording a delivery failure');
  } else {
    throw new InvalidOrderTransitionError(`Transition from "${order.stage}" to "${toStage}" is not allowed`);
  }

  requireActorStage(actor, requiredStage, `Stage "${requiredStage}" permission is required to move order to "${toStage}"`);

  if (toStage === 'confirmed' && needsTransferReceipt(order.workflow, order.paymentMethod) && !optionalTrimmed(note)) {
    throw new InvalidPedidosDataError({ note: ['A transfer receipt reference is required to confirm this order'] });
  }

  if (order.stage === 'confirmed' && toStage === 'preparing' && policy?.requirePrepaymentBeforePrep && !order.paid) {
    throw new InvalidOrderTransitionError('Prepayment is required before moving order to preparation');
  }

  const statusEntry = buildStatusEntry(ids, {
    fromStage: order.stage,
    stage: toStage,
    at: now,
    actor,
    note,
  });
  const trailEntry = buildTrailEntry(ids, actor, `Transitioned order from ${order.stage} to ${toStage}`, now);

  return {
    ...order,
    stage: toStage,
    ...(order.workflow ? { workflow: { ...order.workflow, dueAt: null } } : {}),
    scheduledFor: null,
    statusHistory: [...order.statusHistory, statusEntry],
    operatorTrail: [...order.operatorTrail, trailEntry],
    updatedAt: now,
  };
}

/** Updates or clears logistics metadata (carrier, courierName, trackingNumber) on a non-terminal order. */
export function updateOrderLogistics(
  order: PedidosOrder,
  input: UpdateOrderLogisticsInput,
  actor: OrderActor,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
): PedidosOrder {
  requireActorStage(actor, 'dispatch', 'Dispatch permission is required to update logistics');
  if (isTerminalOrderStage(order.stage)) {
    throw new InvalidOrderTransitionError(`Cannot update logistics on terminal order "${order.stage}"`);
  }

  const next: PedidosOrder = {
    ...order,
    operatorTrail: [...order.operatorTrail, buildTrailEntry(ids, actor, 'Updated order logistics', now)],
    updatedAt: now,
  };

  if (input.carrier !== undefined) {
    const cleaned = optionalTrimmed(input.carrier);
    if (cleaned !== undefined) next.carrier = cleaned;
    else delete next.carrier;
  }
  if (input.courierName !== undefined) {
    const cleaned = optionalTrimmed(input.courierName);
    if (cleaned !== undefined) next.courierName = cleaned;
    else delete next.courierName;
  }
  if (input.trackingNumber !== undefined) {
    const cleaned = optionalTrimmed(input.trackingNumber);
    if (cleaned !== undefined) next.trackingNumber = cleaned;
    else delete next.trackingNumber;
  }

  return next;
}

const SCHEDULER: OrderActor = {
  id: 'scheduler',
  name: 'Sistema',
  email: 'scheduler@necto.invalid',
  role: 'admin',
  stages: ['confirmation'],
  canCollectCash: false,
};

export function needsTransferReceipt(workflow: OrderWorkflow | undefined, method: OrderPaymentMethod): boolean {
  return method === 'transfer' && !!workflow?.requireTransferReceipt;
}

function shouldAutoConfirm(workflow: OrderWorkflow | undefined, method: OrderPaymentMethod): boolean {
  return workflow?.mode === 'automatic' && !workflow.highFreight && !needsTransferReceipt(workflow, method);
}

function confirmationDeadline(workflow: OrderWorkflow, now: Date): Date | null {
  // In automatic mode the wizard hides expiry settings, even for manual exceptions.
  return workflow.mode === 'automatic' ? null : new Date(now.getTime() + workflow.confirmationMinutes * 60_000);
}

function confirmationExpired(order: PedidosOrder, now: Date): boolean {
  return order.stage === 'new' && !order.scheduledFor && order.workflow?.expiryAction === 'auto_cancel' &&
    !!order.workflow.dueAt && order.workflow.dueAt <= now;
}

export function cancelExpiredConfirmation(order: PedidosOrder, now: Date): PedidosOrder | null {
  if (!confirmationExpired(order, now)) return null;
  return cancelOrder(order, { cause: 'other', reason: 'Confirmation deadline expired' }, SCHEDULER, now);
}

export function activateDueScheduledOrder(
  order: PedidosOrder,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
): PedidosOrder | null {
  if (!order.scheduledFor || !(order.scheduledFor.getTime() <= now.getTime()) ||
      isTerminalOrderStage(order.stage) || order.stage === 'in_transit') return null;

  return scheduleOrActivateOrder(order, null, SCHEDULER, now, ids);
}

/**
 * Schedules a non-terminal, non-in-transit order to a future date (resetting stage to `new`),
 * or activates a scheduled order (`scheduledFor = null`, stage `new`).
 */
export function scheduleOrActivateOrder(
  order: PedidosOrder,
  scheduledFor: Date | null,
  actor: OrderActor,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
): PedidosOrder {
  requireActorStage(actor, 'confirmation', 'Confirmation permission is required to schedule or activate an order');
  if (isTerminalOrderStage(order.stage)) {
    throw new InvalidOrderTransitionError(`Cannot schedule or activate terminal order "${order.stage}"`);
  }
  if (order.stage === 'in_transit') {
    throw new InvalidOrderTransitionError('Cannot reschedule an order that is already in transit');
  }

  if (scheduledFor !== null) {
    if (!(scheduledFor instanceof Date) || Number.isNaN(scheduledFor.getTime())) {
      throw new InvalidPedidosDataError({ scheduledFor: ['scheduledFor must be a valid date'] });
    }
    if (scheduledFor.getTime() <= now.getTime()) {
      throw new InvalidPedidosDataError({ scheduledFor: ['scheduledFor must be a future date'] });
    }
  }

  if (!scheduledFor && !order.scheduledFor) throw new InvalidOrderTransitionError('Order is not scheduled');
  if (confirmationExpired(order, now)) throw new InvalidOrderTransitionError('Confirmation deadline expired');
  const isScheduling = scheduledFor !== null;
  const automatic = !isScheduling && shouldAutoConfirm(order.workflow, order.paymentMethod);
  const dueAt = !isScheduling && order.workflow ? confirmationDeadline(order.workflow, now) : null;
  const label = isScheduling ? 'Order scheduled' : 'Scheduled order activated';
  const action = isScheduling
    ? `Scheduled order for ${scheduledFor.toISOString()}`
    : 'Activated scheduled order';

  const statusEntry = buildStatusEntry(ids, {
    fromStage: order.stage,
    stage: 'new',
    label,
    at: now,
    actor,
  });
  const trailEntry = buildTrailEntry(ids, actor, action, now);

  return {
    ...order,
    stage: automatic ? 'confirmed' : 'new',
    scheduledFor,
    ...(order.workflow ? { workflow: { ...order.workflow, dueAt } } : {}),
    statusHistory: [...order.statusHistory, statusEntry, ...(automatic
      ? [buildStatusEntry(ids, { fromStage: 'new', stage: 'confirmed', at: now, actor: SCHEDULER })] : [])],
    operatorTrail: [...order.operatorTrail, trailEntry, ...(automatic
      ? [buildTrailEntry(ids, SCHEDULER, 'Automatically confirmed order', now)] : [])],
    updatedAt: now,
  };
}

/**
 * Records a structured delivery failure attempt on a delivery order in `in_transit` or `ready`.
 * - `retry`: requires `admin` or `dispatch`, returns order to `ready`, sets `urgent: true` and `scheduledFor: null`.
 * - `cancel`: requires `admin` when order is `in_transit` (or `dispatch`/`admin` when `ready`), validates unit counts,
 *   moves order to `cancelled` with `cause: 'undeliverable'` and `refundStatus: order.paid ? 'pending' : 'none'`.
 */
export function recordOrderDeliveryFailure(
  order: PedidosOrder,
  input: RecordDeliveryFailureInput,
  actor: OrderActor,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
): PedidosOrder {
  if (isTerminalOrderStage(order.stage)) {
    throw new InvalidOrderTransitionError(`Cannot record delivery failure on terminal order "${order.stage}"`);
  }
  if (order.modality !== 'delivery') {
    throw new InvalidOrderTransitionError('Delivery failures can only be recorded on delivery orders');
  }
  if (order.stage !== 'in_transit' && order.stage !== 'ready') {
    throw new InvalidOrderTransitionError(
      `Delivery failures can only be recorded when order is in "in_transit" or "ready", not "${order.stage}"`,
    );
  }

  const errors: Record<string, string[]> = {};
  if (!(DELIVERY_FAILURE_MOTIVES as readonly string[]).includes(input.motive)) {
    addError(errors, 'motive', `motive must be one of: ${DELIVERY_FAILURE_MOTIVES.join(', ')}`);
  }
  if (!(DELIVERY_FAILURE_OUTCOMES as readonly string[]).includes(input.outcome)) {
    addError(errors, 'outcome', `outcome must be one of: ${DELIVERY_FAILURE_OUTCOMES.join(', ')}`);
  }
  const rawReturnStatus = input.returnStatus ?? 'pending_return';
  if (!(RETURN_STATUSES as readonly string[]).includes(rawReturnStatus)) {
    addError(errors, 'returnStatus', `returnStatus must be one of: ${RETURN_STATUSES.join(', ')}`);
  }

  if (input.unitsSent !== undefined) {
    const sent = input.unitsSent;
    const recovered = input.unitsRecovered ?? 0;
    const missing = input.unitsMissing ?? 0;
    if (!Number.isInteger(sent) || sent < 0) {
      addError(errors, 'unitsSent', 'unitsSent must be a non-negative integer');
    }
    if (!Number.isInteger(recovered) || recovered < 0) {
      addError(errors, 'unitsRecovered', 'unitsRecovered must be a non-negative integer');
    }
    if (!Number.isInteger(missing) || missing < 0) {
      addError(errors, 'unitsMissing', 'unitsMissing must be a non-negative integer');
    }
    if (
      Number.isInteger(sent) &&
      Number.isInteger(recovered) &&
      Number.isInteger(missing) &&
      recovered + missing !== sent
    ) {
      addError(errors, 'unitsRecovered', 'unitsRecovered + unitsMissing must equal unitsSent');
    }
  }

  if (hasErrors(errors)) {
    throw new InvalidPedidosDataError(errors);
  }

  const motive = input.motive as DeliveryFailureMotive;
  const outcome = input.outcome as DeliveryFailureOutcome;
  const returnStatus = rawReturnStatus as ReturnStatus;

  if (outcome === 'retry') {
    requireActorStage(actor, 'dispatch', 'Dispatch permission is required to retry delivery');
  } else if (order.stage === 'in_transit') {
    requireAdmin(actor, 'Only an administrator can cancel an order after dispatch');
  } else {
    requireActorStage(actor, 'dispatch', 'Dispatch permission is required to cancel a failed delivery');
  }

  const motiveLabel = MOTIVE_LABELS[motive];
  const detail = optionalTrimmed(input.detail);
  const evidence = optionalTrimmed(input.evidence);

  const attempt: OrderDeliveryAttempt = {
    id: ids(),
    attemptNumber: order.deliveryAttempts.length + 1,
    status: outcome === 'cancel' ? 'resolved' : 'pending',
    ...(outcome === 'cancel' ? { resolvedAt: now, resolvedBy: actor.email } : {}),
    trackingNumber: order.trackingNumber || 'SIN-GUIA-' + order.code,
    carrier: order.carrier ?? '',
    destination: order.address,
    motive,
    motiveLabel,
    ...(detail !== undefined ? { detail } : {}),
    outcome,
    returnStatus,
    ...(input.unitsSent !== undefined
      ? {
          unitsSent: input.unitsSent,
          unitsRecovered: input.unitsRecovered ?? 0,
          unitsMissing: input.unitsMissing ?? 0,
        }
      : {}),
    ...(evidence !== undefined ? { evidence } : {}),
    actor: actor.name,
    at: now,
  };

  if (outcome === 'retry') {
    const statusEntry = buildStatusEntry(ids, {
      fromStage: order.stage,
      stage: 'ready',
      label: 'Returned to ready for delivery retry',
      at: now,
      actor,
      note: detail ?? motiveLabel,
    });
    const trailEntry = buildTrailEntry(ids, actor, `Recorded delivery failure (${motive}) for retry`, now);
    return {
      ...order,
      stage: 'ready',
      urgent: true,
      scheduledFor: null,
      deliveryAttempts: [...order.deliveryAttempts, attempt],
      statusHistory: [...order.statusHistory, statusEntry],
      operatorTrail: [...order.operatorTrail, trailEntry],
      updatedAt: now,
    };
  }

  const reason = detail ?? motiveLabel;
  const statusEntry = buildStatusEntry(ids, {
    fromStage: order.stage,
    stage: 'cancelled',
    label: 'Cancelled after failed delivery',
    at: now,
    actor,
    note: reason,
  });
  const trailEntry = buildTrailEntry(ids, actor, `Cancelled order after delivery failure (${motive})`, now);
  return {
    ...order,
    stage: 'cancelled',
    scheduledFor: null,
    cancellation: {
      cause: 'undeliverable',
      reason,
      cancelledBy: actor.name,
      cancelledAt: now,
      refundStatus: order.paid ? 'pending' : 'none',
    },
    deliveryAttempts: [...order.deliveryAttempts, attempt],
    statusHistory: [...order.statusHistory, statusEntry],
    operatorTrail: [...order.operatorTrail, trailEntry],
    updatedAt: now,
  };
}

function validateReceivedAmount(amount: number | undefined, expected: number, required = false): number {
  if (amount === undefined && !required) return expected;
  if (amount === undefined || !Number.isFinite(amount) || amount < 0 || toCents(amount) < toCents(expected)) {
    throw new InvalidPedidosDataError({ receivedAmount: [`receivedAmount must be at least ${expected}`] });
  }
  return roundMoney(amount);
}

/**
 * Closes delivery (from `in_transit` for delivery orders, or `ready` for pickup/on_site orders).
 * Validates cash/COD received amount when collecting payment, transitions to `delivered`, marks `paid = true`,
 * attaches `paymentClosing`, and returns the corresponding append-only payment journal entry.
 */
export function closeOrderDelivery(
  order: PedidosOrder,
  input: CloseOrderDeliveryInput,
  actor: OrderActor,
  receiptReference: string,
  now: Date,
  idempotency?: IdempotencyMeta,
  ids: OrderIdGenerator = randomUUID,
): { order: PedidosOrder; journalEntry: PedidosPaymentJournalEntry } {
  if (isTerminalOrderStage(order.stage)) {
    throw new InvalidOrderTransitionError(`Cannot close delivery on terminal order "${order.stage}"`);
  }

  const canClose =
    (order.modality === 'delivery' && order.stage === 'in_transit') ||
    (order.modality !== 'delivery' && order.stage === 'ready');
  if (!canClose) {
    throw new InvalidOrderTransitionError(
      order.modality === 'delivery'
        ? `Delivery order must be in "in_transit" to close delivery (currently "${order.stage}")`
        : `Pickup or on-site order must be in "ready" to close delivery (currently "${order.stage}")`,
    );
  }

  requireActorStage(actor, 'dispatch', 'Dispatch permission is required to close delivery');

  if (!order.paid) {
    requireCashPermission(actor, 'Cash collection requires explicit cash permission');
  }

  const isCashInstrument = order.paymentMethod === 'cash' || order.paymentMethod === 'cod';
  const total = roundMoney(order.total);
  const expectedAmount = order.paid ? 0 : total;
  const receivedAmount = validateReceivedAmount(input.receivedAmount, expectedAmount, !order.paid);
  if (order.paid && receivedAmount !== 0) {
    throw new InvalidPedidosDataError({ receivedAmount: ['A paid order cannot receive another payment at delivery'] });
  }
  const changeAmount = moneyDifference(receivedAmount, expectedAmount);
  const recipientName = optionalTrimmed(input.recipientName) ?? order.customerName;
  const cashCustodian = optionalTrimmed(input.cashCustodian) ?? actor.name;

  const paymentClosing: OrderPaymentClosing = {
    receiptReference,
    expectedAmount,
    receivedAmount,
    changeAmount,
    balance: 0,
    currency: order.currency,
    recipientName,
    closedBy: actor.name,
    authorizedBy: actor.email,
    cashCustodian,
    closedAt: now,
    ...(idempotency?.key ? { idempotencyKey: idempotency.key } : {}),
  };

  const statusEntry = buildStatusEntry(ids, {
    fromStage: order.stage,
    stage: 'delivered',
    label: 'Order delivered and closed',
    at: now,
    actor,
    note: input.note,
  });
  const trailEntry = buildTrailEntry(
    ids,
    actor,
    `Closed delivery (${receiptReference}, received ${receivedAmount})`,
    now,
  );

  const nextOrder: PedidosOrder = {
    ...order,
    total,
    stage: 'delivered',
    paid: true,
    ...(isCashInstrument && receivedAmount > 0 ? { paidWith: receivedAmount } : {}),
    paymentClosing,
    deliveredAt: now,
    scheduledFor: null,
    statusHistory: [...order.statusHistory, statusEntry],
    operatorTrail: [...order.operatorTrail, trailEntry],
    updatedAt: now,
  };

  const journalEntry: PedidosPaymentJournalEntry = {
    id: ids(),
    reference: receiptReference,
    businessId: order.businessId,
    orderId: order.id,
    orderCode: order.code,
    orderVersion: order.version + 1,
    direction: 'in',
    instrument: order.paymentMethod,
    currency: order.currency,
    expectedAmount,
    receivedAmount,
    changeAmount,
    netAmount: expectedAmount,
    balanceAfter: 0,
    recipientName,
    actorName: actor.name,
    actorEmail: actor.email,
    authorizedBy: actor.email,
    cashCustodian,
    idempotencyKey: idempotency?.key ?? `close:${order.id}:v${order.version}`,
    idempotencyFingerprint: idempotency?.fingerprint ?? '',
    createdAt: now,
  };

  return { order: nextOrder, journalEntry };
}

/** Refuse to compound historical discrepancies or compensate a payment without its receipt. */
export function checkPaymentJournal(order: PedidosOrder, entries: PedidosPaymentJournalEntry[]): string | undefined {
  const net = entries.reduce((sum, entry) =>
    sum + (entry.direction === 'in' ? 1 : -1) * toCents(entry.netAmount), 0);
  const latest = entries.reduce<PedidosPaymentJournalEntry | undefined>((last, entry) =>
    !last || entry.orderVersion > last.orderVersion ? entry : last, undefined);
  if (net !== (order.paid ? toCents(order.total) : 0) ||
      (order.paid && (latest?.direction !== 'in' || toCents(latest.netAmount) !== net))) {
    throw new InvalidOrderTransitionError('Payment journal requires reconciliation');
  }
  return order.paid ? latest?.reference : undefined;
}

/** A charge, correction or full refund always appends exactly one movement. */
export function recordOrderPayment(
  order: PedidosOrder,
  input: RecordOrderPaymentInput,
  actor: OrderActor,
  receiptReference: string,
  now: Date,
  idempotency?: IdempotencyMeta,
  ids: OrderIdGenerator = randomUUID,
): { order: PedidosOrder; journalEntry: PedidosPaymentJournalEntry } {
  requireCashPermission(actor, 'Recording payment requires explicit cash permission');
  if (input.refund) {
    if (input.paid || order.stage !== 'cancelled' || order.cancellation?.refundStatus !== 'pending' || !order.paid) {
      throw new InvalidOrderTransitionError('No pending refund on this order');
    }
  } else if (order.stage === 'cancelled') {
    throw new InvalidOrderTransitionError('Cannot record payment on a cancelled order');
  } else if (order.paid === input.paid) {
    throw new InvalidOrderTransitionError(order.paid ? 'Order is already paid' : 'Order has no payment to reverse');
  } else if (order.stage === 'delivered' && !input.paid) {
    throw new InvalidOrderTransitionError('Cannot reverse payment on a delivered order');
  } else if (confirmationExpired(order, now)) {
    throw new InvalidOrderTransitionError('Confirmation deadline expired');
  }

  const reason = optionalTrimmed(input.note);
  if (!input.paid) {
    if (!reason || reason.length > 300) {
      throw new InvalidPedidosDataError({ note: ['A reason of up to 300 characters is required'] });
    }
    if (input.receivedAmount != null || (input.paymentMethod && input.paymentMethod !== order.paymentMethod)) {
      throw new InvalidPedidosDataError({ paymentMethod: ['Outflows must use the original payment amount and method'] });
    }
  }

  const effectiveMethod = (input.paymentMethod ?? order.paymentMethod) as OrderPaymentMethod;
  if (!(ORDER_PAYMENT_METHODS as readonly string[]).includes(effectiveMethod)) {
    throw new InvalidPedidosDataError({
      paymentMethod: [`paymentMethod must be one of: ${ORDER_PAYMENT_METHODS.join(', ')}`],
    });
  }

  const total = roundMoney(order.total);
  const receivedAmount = validateReceivedAmount(input.receivedAmount, input.paid ? total : 0);
  const cashCustodian = optionalTrimmed(input.cashCustodian) ?? actor.name;
  const noteSuffix = reason ? ` (${reason})` : '';

  if (input.paid) {
    const changeAmount = moneyDifference(receivedAmount, total);

    const nextOrder: PedidosOrder = {
      ...order,
      total,
      paymentMethod: effectiveMethod,
      paid: true,
      ...(input.receivedAmount !== undefined ? { paidWith: receivedAmount } : {}),
      operatorTrail: [
        ...order.operatorTrail,
        buildTrailEntry(ids, actor, `Recorded payment (${effectiveMethod})${noteSuffix}`, now),
      ],
      updatedAt: now,
    };

    const journalEntry: PedidosPaymentJournalEntry = {
      id: ids(),
      reference: receiptReference,
      businessId: order.businessId,
      orderId: order.id,
      orderCode: order.code,
      orderVersion: order.version + 1,
      direction: 'in',
      instrument: effectiveMethod,
      currency: order.currency,
      expectedAmount: total,
      receivedAmount,
      changeAmount,
      netAmount: total,
      balanceAfter: 0,
      recipientName: order.customerName,
      actorName: actor.name,
      actorEmail: actor.email,
      authorizedBy: actor.email,
      cashCustodian,
      idempotencyKey: idempotency?.key ?? `payment:${order.id}:v${order.version}`,
      idempotencyFingerprint: idempotency?.fingerprint ?? '',
      createdAt: now,
    };

    return { order: nextOrder, journalEntry };
  }

  const nextOrder: PedidosOrder = {
    ...order,
    total,
    paymentMethod: effectiveMethod,
    paid: false,
    ...(input.refund && order.cancellation
      ? { cancellation: { ...order.cancellation, refundStatus: 'refunded' as const } } : {}),
    operatorTrail: [
      ...order.operatorTrail,
      buildTrailEntry(ids, actor, input.refund ? 'Recorded full refund' : 'Reversed payment', now),
    ],
    updatedAt: now,
  };
  delete nextOrder.paidWith;

  const journalEntry: PedidosPaymentJournalEntry = {
    id: ids(),
    reference: receiptReference,
    businessId: order.businessId,
    orderId: order.id,
    orderCode: order.code,
    orderVersion: order.version + 1,
    direction: 'out',
    outflow: input.refund ? 'refund' : 'reversal',
    reason,
    instrument: effectiveMethod,
    currency: order.currency,
    expectedAmount: total,
    receivedAmount: 0,
    changeAmount: 0,
    netAmount: total,
    balanceAfter: input.refund ? 0 : total,
    recipientName: order.customerName,
    actorName: actor.name,
    actorEmail: actor.email,
    authorizedBy: actor.email,
    cashCustodian,
    idempotencyKey: idempotency?.key ?? `payment-reversal:${order.id}:v${order.version}`,
    idempotencyFingerprint: idempotency?.fingerprint ?? '',
    createdAt: now,
  };

  return { order: nextOrder, journalEntry };
}

/**
 * Cancels a non-terminal order.
 * - While `in_transit`: ONLY `admin` is allowed.
 * - Before `in_transit`: `admin` or `confirmation` stage is required.
 * Requires a valid `cause`, and a non-empty `reason` when `cause === 'other'`.
 */
export function cancelOrder(
  order: PedidosOrder,
  input: CancelOrderInput,
  actor: OrderActor,
  now: Date,
  ids: OrderIdGenerator = randomUUID,
  policy?: CancelOrderPolicy,
): PedidosOrder {
  if (isTerminalOrderStage(order.stage)) {
    throw new InvalidOrderTransitionError(`Cannot cancel terminal order "${order.stage}"`);
  }

  if (order.stage === 'in_transit') {
    requireAdmin(actor, 'Only an administrator can cancel an order that is in transit');
  } else {
    requireActorStage(actor, 'confirmation', 'Confirmation or administrator permission is required to cancel an order');
    if (actor.role !== 'admin' && policy?.cancellationLimit) {
      const limit = policy.cancellationLimit;
      if (limit === 'never') {
        throw new PedidosOperationForbiddenError(
          'Only an administrator can cancel orders under the current cancellation policy',
        );
      }
      if (limit === 'before_confirmation' && order.stage !== 'new') {
        throw new PedidosOperationForbiddenError('Operators can only cancel orders before confirmation');
      }
      if (limit === 'before_preparation' && order.stage !== 'new' && order.stage !== 'confirmed') {
        throw new PedidosOperationForbiddenError('Operators can only cancel orders before preparation begins');
      }
    }
  }

  const errors: Record<string, string[]> = {};
  const causeValid = (CANCELLATION_CAUSES as readonly string[]).includes(input.cause);
  if (!causeValid) {
    addError(errors, 'cause', `cause must be one of: ${CANCELLATION_CAUSES.join(', ')}`);
  }

  const trimmedReason = optionalTrimmed(input.reason);
  if (input.cause === 'other' && !trimmedReason) {
    addError(errors, 'reason', 'reason is required when cause is "other"');
  }

  if (hasErrors(errors)) {
    throw new InvalidPedidosDataError(errors);
  }

  const cause = input.cause as CancellationCause;
  const reason = trimmedReason ?? CANCELLATION_LABELS[cause];

  const statusEntry = buildStatusEntry(ids, {
    fromStage: order.stage,
    stage: 'cancelled',
    label: STAGE_LABELS.cancelled,
    at: now,
    actor,
    note: reason,
  });
  const trailEntry = buildTrailEntry(ids, actor, `Cancelled order (${cause}): ${reason}`, now);

  return {
    ...order,
    stage: 'cancelled',
    scheduledFor: null,
    cancellation: {
      cause,
      reason,
      cancelledBy: actor.name,
      cancelledAt: now,
      refundStatus: order.paid ? 'pending' : 'none',
    },
    statusHistory: [...order.statusHistory, statusEntry],
    operatorTrail: [...order.operatorTrail, trailEntry],
    updatedAt: now,
  };
}
