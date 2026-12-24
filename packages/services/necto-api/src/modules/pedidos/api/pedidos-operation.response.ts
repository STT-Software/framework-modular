import { needsTransferReceipt } from '../domain/order-operations';
import type { PedidosWorkspaceState } from '../application/pedidos-operation.service';
import type {
  OrderAddress,
  PedidosCustomerAddress,
  PedidosOrder,
  PedidosPaymentJournalEntry,
} from '../domain/order';

function serializeAddress(address: OrderAddress) {
  return {
    street: address.street,
    ...(address.neighborhood !== undefined ? { neighborhood: address.neighborhood } : {}),
    ...(address.reference !== undefined ? { reference: address.reference } : {}),
    ...(address.department !== undefined ? { department: address.department } : {}),
    ...(address.city !== undefined ? { city: address.city } : {}),
    ...(address.notes !== undefined ? { notes: address.notes } : {}),
  };
}

/**
 * Public JSON view of an operational order.
 * Strips internal persistence fields (`_id`, `idempotencyKey`, `idempotencyFingerprint`, `normalizedPhone`).
 */
export function toPedidosOrderResponse(order: PedidosOrder) {
  return {
    id: order.id,
    businessId: order.businessId,
    code: order.code,
    version: order.version,
    configVersion: order.configVersion,
    currency: order.currency,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    items: order.items.map((item) => ({
      id: item.id,
      ...(item.productId !== undefined ? { productId: item.productId } : {}),
      name: item.name,
      ...(item.variant !== undefined ? { variant: item.variant } : {}),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      ...(item.image !== undefined ? { image: item.image } : {}),
    })),
    extraCharges: order.extraCharges.map((charge) => ({
      id: charge.id,
      label: charge.label,
      amount: charge.amount,
    })),
    shippingFee: order.shippingFee,
    subtotal: order.subtotal,
    total: order.total,
    modality: order.modality,
    ...(order.table !== undefined ? { table: order.table } : {}),
    ...(order.address !== undefined ? { address: serializeAddress(order.address) } : {}),
    ...(order.carrier !== undefined ? { carrier: order.carrier } : {}),
    ...(order.courierName !== undefined ? { courierName: order.courierName } : {}),
    ...(order.trackingNumber !== undefined ? { trackingNumber: order.trackingNumber } : {}),
    paymentMethod: order.paymentMethod,
    paid: order.paid,
    ...(order.paidWith !== undefined ? { paidWith: order.paidWith } : {}),
    ...(order.paymentClosing !== undefined
      ? {
          paymentClosing: {
            receiptReference: order.paymentClosing.receiptReference,
            expectedAmount: order.paymentClosing.expectedAmount,
            receivedAmount: order.paymentClosing.receivedAmount,
            changeAmount: order.paymentClosing.changeAmount,
            balance: order.paymentClosing.balance,
            currency: order.paymentClosing.currency,
            recipientName: order.paymentClosing.recipientName,
            closedBy: order.paymentClosing.closedBy,
            ...(order.paymentClosing.authorizedBy !== undefined
              ? { authorizedBy: order.paymentClosing.authorizedBy }
              : {}),
            cashCustodian: order.paymentClosing.cashCustodian,
            closedAt: order.paymentClosing.closedAt.toISOString(),
          },
        }
      : {}),
    channel: order.channel,
    ...(order.conversationId ? { conversationId: order.conversationId } : {}),
    receiptId: order.receiptId ?? (order.channel === 'storefront' ? order.id : undefined),
    stage: order.stage,
    scheduledFor: order.scheduledFor ? order.scheduledFor.toISOString() : null,
    ...(order.workflow ? {
      workflow: {
        mode: order.workflow.mode,
        highFreight: order.workflow.highFreight,
        confirmationMinutes: order.workflow.confirmationMinutes,
        expiryAction: order.workflow.expiryAction,
        preparationMinutes: order.workflow.preparationMinutes,
        urgencyThresholdMinutes: order.workflow.urgencyThresholdMinutes,
        receiptRequired: needsTransferReceipt(order.workflow, order.paymentMethod),
        dueAt: order.stage === 'new' ? order.workflow.dueAt?.toISOString() ?? null : null,
      },
    } : {}),
    urgent: order.urgent,
    ...(order.notes !== undefined ? { notes: order.notes } : {}),
    ...(order.cancellation !== undefined
      ? {
          cancellation: {
            cause: order.cancellation.cause,
            reason: order.cancellation.reason,
            cancelledBy: order.cancellation.cancelledBy,
            cancelledAt: order.cancellation.cancelledAt.toISOString(),
            refundStatus: order.cancellation.refundStatus,
          },
        }
      : {}),
    deliveryAttempts: order.deliveryAttempts.map((attempt) => ({
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      motive: attempt.motive,
      motiveLabel: attempt.motiveLabel,
      ...(attempt.detail !== undefined ? { detail: attempt.detail } : {}),
      outcome: attempt.outcome,
      returnStatus: attempt.returnStatus,
      ...(attempt.unitsSent !== undefined ? { unitsSent: attempt.unitsSent } : {}),
      ...(attempt.unitsRecovered !== undefined ? { unitsRecovered: attempt.unitsRecovered } : {}),
      ...(attempt.unitsMissing !== undefined ? { unitsMissing: attempt.unitsMissing } : {}),
      ...(attempt.evidence !== undefined ? { evidence: attempt.evidence } : {}),
      actor: attempt.actor,
      at: attempt.at.toISOString(),
    })),
    statusHistory: order.statusHistory.map((entry) => ({
      id: entry.id,
      ...(entry.fromStage !== undefined ? { fromStage: entry.fromStage } : {}),
      stage: entry.stage,
      label: entry.label,
      at: entry.at.toISOString(),
      operator: entry.operator,
      ...(entry.actorId !== undefined ? { actorId: entry.actorId } : {}),
      ...(entry.role !== undefined ? { role: entry.role } : {}),
      ...(entry.note !== undefined ? { note: entry.note } : {}),
    })),
    operatorTrail: order.operatorTrail.map((entry) => ({
      id: entry.id,
      operator: entry.operator,
      ...(entry.actorId !== undefined ? { actorId: entry.actorId } : {}),
      action: entry.action,
      at: entry.at.toISOString(),
    })),
    ...(order.deliveredAt !== undefined ? { deliveredAt: order.deliveredAt.toISOString() } : {}),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

/** Public JSON view of a reusable customer delivery address. Strips `normalizedPhone` and `normalizedStreet`. */
export function toPedidosCustomerAddressResponse(record: PedidosCustomerAddress) {
  return {
    id: record.id,
    businessId: record.businessId,
    phone: record.phone,
    customerName: record.customerName,
    address: serializeAddress(record.address),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** Public JSON view of an append-only payment journal entry. Strips internal idempotency fields. */
export function toPedidosPaymentJournalResponse(entry: PedidosPaymentJournalEntry) {
  return {
    id: entry.id,
    reference: entry.reference,
    businessId: entry.businessId,
    orderId: entry.orderId,
    orderCode: entry.orderCode,
    orderVersion: entry.orderVersion,
    direction: entry.direction,
    ...(entry.outflow ? { outflow: entry.outflow } : {}),
    ...(entry.originalReference ? { originalReference: entry.originalReference } : {}),
    ...(entry.reason ? { reason: entry.reason } : {}),
    instrument: entry.instrument,
    currency: entry.currency,
    expectedAmount: entry.expectedAmount,
    receivedAmount: entry.receivedAmount,
    changeAmount: entry.changeAmount,
    netAmount: entry.netAmount,
    balanceAfter: entry.balanceAfter,
    recipientName: entry.recipientName,
    actorName: entry.actorName,
    actorEmail: entry.actorEmail,
    ...(entry.authorizedBy !== undefined ? { authorizedBy: entry.authorizedBy } : {}),
    cashCustodian: entry.cashCustodian,
    createdAt: entry.createdAt.toISOString(),
  };
}

export function toPedidosWorkspaceResponse(workspace: PedidosWorkspaceState) {
  return {
    business: { ...workspace.business },
    actor: {
      ...(workspace.actor.id !== undefined ? { id: workspace.actor.id } : {}),
      name: workspace.actor.name,
      email: workspace.actor.email,
      role: workspace.actor.role,
      stages: [...workspace.actor.stages],
      canCollectCash: workspace.actor.canCollectCash,
    },
    boardLayout: workspace.boardLayout,
    configVersion: workspace.configVersion,
    configReady: workspace.configReady,
    modalities: [...workspace.modalities],
    onSiteMode: workspace.onSiteMode,
    fulfillment: {
      hasOwnCourier: workspace.fulfillment.hasOwnCourier,
      carriers: workspace.fulfillment.carriers.map((carrier) => ({ ...carrier })),
      pickupMode: workspace.fulfillment.pickupMode,
      confirmationMode: workspace.fulfillment.confirmationMode,
      whatsappNumber: workspace.fulfillment.whatsappNumber,
      riskThresholdActive: workspace.fulfillment.riskThresholdActive,
      maxShippingCostRisk: workspace.fulfillment.maxShippingCostRisk,
      shippingPricingMode: workspace.fulfillment.shippingPricingMode,
      flatShippingFee: workspace.fulfillment.flatShippingFee,
      freeShippingThreshold: workspace.fulfillment.freeShippingThreshold,
      minimumOrderActive: workspace.fulfillment.minimumOrderActive,
      minimumOrderAmount: workspace.fulfillment.minimumOrderAmount,
    },
    payments: {
      methods: [...workspace.payments.methods],
      requireTransferReceipt: workspace.payments.requireTransferReceipt,
      requirePrepaymentBeforePrep: workspace.payments.requirePrepaymentBeforePrep,
      confirmationExpiryAction: workspace.payments.confirmationExpiryAction,
      cancellationLimit: workspace.payments.cancellationLimit,
    },
    sla: { ...workspace.sla },
    policy: {
      version: workspace.policy.version,
      profile: workspace.policy.profile,
      modalities: [...workspace.policy.modalities],
      onSiteMode: workspace.policy.onSiteMode,
      hasOwnCourier: workspace.policy.hasOwnCourier,
      carriers: workspace.policy.carriers.map((carrier) => ({ ...carrier })),
      shippingPricingMode: workspace.policy.shippingPricingMode,
      flatShippingFee: workspace.policy.flatShippingFee,
      freeShippingThreshold: workspace.policy.freeShippingThreshold,
      minimumOrderActive: workspace.policy.minimumOrderActive,
      minimumOrderAmount: workspace.policy.minimumOrderAmount,
      paymentMethods: [...workspace.policy.paymentMethods],
      allowedOrderPaymentMethods: [...workspace.policy.allowedOrderPaymentMethods],
      requirePrepaymentBeforePrep: workspace.policy.requirePrepaymentBeforePrep,
      cancellationLimit: workspace.policy.cancellationLimit,
      outOfHoursPolicy: workspace.policy.outOfHoursPolicy,
      outOfHoursAutoReply: workspace.policy.outOfHoursAutoReply,
      outOfHoursMessage: workspace.policy.outOfHoursMessage,
      openNow: workspace.policy.openNow,
      usingPublishedSnapshot: workspace.policy.usingPublishedSnapshot,
    },
    orders: workspace.orders.map(toPedidosOrderResponse),
    addresses: workspace.addresses.map(toPedidosCustomerAddressResponse),
    journal: workspace.journal.map(toPedidosPaymentJournalResponse),
  };
}
