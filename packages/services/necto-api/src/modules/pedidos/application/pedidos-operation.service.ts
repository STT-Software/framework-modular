import { randomUUID } from 'node:crypto';
import { conversationPhone } from '../domain/conversation-operations';
import { PedidosConversationRepository } from '../domain/pedidos-conversation.repository';
import { PedidosBoardLayoutRepository, validateBoardLayout, type OrderBoardColumn, type OrderBoardLayout } from '../domain/board-layout';
import { openOrderIncident, projectIncident, requireAttempt, resolveOrderIncident, type ResolveIncidentInput } from '../domain/order-incidents';
import { Injectable, Optional } from '@nestjs/common';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import { BusinessAccessChecks, type AccessRole } from '../../business-access/public';
import { BusinessScheduleReader } from '../../business-setup/public';
import { AdministeredBusinessProfiles, BusinessDirectory } from '../../businesses/public';
import {
  OPERATOR_STAGES,
  PEDIDOS_MODULE_ID,
  type CancellationStage,
  type OnSiteMode,
  type OperatorStage,
  type OutOfHoursPolicy,
  type PaymentMethodId,
  type PedidosModality,
  type PedidosProfileId,
  type ShippingPricingMode,
} from '../domain/catalog';
import {
  type CarrierConfig,
  type FulfillmentSettings,
  type PaymentPoliciesSettings,
  type PedidosConfiguration,
  type SlaSettings,
} from '../domain/configuration';
import {
  InvalidPedidosDataError,
  PedidosBusinessNotFoundError,
  PedidosIdempotencyConflictError,
  PedidosIncompleteError,
  PedidosNotEnabledError,
  PedidosOperationForbiddenError,
  PedidosOrderNotFoundError,
  StalePedidosOrderError,
} from '../domain/errors';
import type { WorkflowPolicy } from '../domain/order-operations';
import type {
  OrderActor,
  OrderPaymentMethod,
  OrderStage,
  PedidosCustomerAddress,
  PedidosOrder,
  PedidosPaymentJournalEntry,
} from '../domain/order';
import {
  buildCustomerAddress,
  canActorCollectCash,
  canActorHandleStage,
  cancelOrder as cancelOrderDomain,
  checkPaymentJournal,
  closeOrderDelivery,
  createOrder as createOrderDomain,
  mapConfigPaymentMethodsToOrderMethods,
  normalizePhoneDigits,
  recordOrderDeliveryFailure,
  recordOrderPayment,
  requireActorStage,
  requireCashPermission,
  scheduleOrActivateOrder,
  transitionOrderStage,
  updateOrderLogistics,
  type CancelOrderInput,
  type CloseOrderDeliveryInput,
  type CreateOrderInput,
  type RecordDeliveryFailureInput,
  type RecordOrderPaymentInput,
  type UpdateOrderLogisticsInput,
  type UpsertCustomerAddressInput,
} from '../domain/order-operations';
import { PedidosAddressRepository } from '../domain/pedidos-address.repository';
import { PedidosTransactions } from '../domain/pedidos-transactions';
import { PedidosOrderRepository } from '../domain/pedidos-order.repository';
import { PedidosPaymentJournalRepository } from '../domain/pedidos-payment-journal.repository';
import { fingerprintOf } from './fingerprint';
import { PedidosConfigurationStore } from './pedidos-configuration.store';
import { PedidosWrites } from './pedidos-writes';

const FALLBACK_CURRENCY = 'COP';
const FALLBACK_TIMEZONE = 'America/Bogota';
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export interface PedidosOperationCaller {
  email: string;
  businessId: string;
  role: AccessRole;
}

export interface CreateOrderCommand extends Omit<CreateOrderInput, 'scheduledFor'> {
  conversationId?: string;
  scheduledFor?: string | null;
}

export interface TransitionOrderCommand {
  expectedVersion: number;
  toStage: OrderStage;
  note?: string;
}

export interface UpdateLogisticsCommand extends UpdateOrderLogisticsInput {
  expectedVersion: number;
}

export interface ScheduleOrderCommand {
  expectedVersion: number;
  scheduledFor?: string | null;
}

export interface RecordDeliveryFailureCommand extends RecordDeliveryFailureInput {
  expectedVersion: number;
}

export interface CloseDeliveryCommand extends CloseOrderDeliveryInput {
  expectedVersion: number;
}

export interface RecordPaymentCommand extends RecordOrderPaymentInput {
  expectedVersion: number;
}

export interface CancelOrderCommand extends CancelOrderInput {
  expectedVersion: number;
}

export interface PedidosOperationPolicy {
  workflow?: WorkflowPolicy;
  version: number;
  profile: PedidosProfileId;
  modalities: PedidosModality[];
  onSiteMode: OnSiteMode;
  hasOwnCourier: boolean;
  carriers: CarrierConfig[];
  shippingPricingMode: ShippingPricingMode;
  flatShippingFee: number;
  freeShippingThreshold: number;
  minimumOrderActive: boolean;
  minimumOrderAmount: number;
  paymentMethods: PaymentMethodId[];
  allowedOrderPaymentMethods: OrderPaymentMethod[];
  requirePrepaymentBeforePrep: boolean;
  cancellationLimit: CancellationStage;
  outOfHoursPolicy: OutOfHoursPolicy;
  outOfHoursAutoReply: boolean;
  outOfHoursMessage: string;
  openNow: boolean;
  usingPublishedSnapshot: boolean;
}

export interface PedidosWorkspaceState {
  boardLayout: OrderBoardLayout | null;
  business: {
    id: string;
    name: string;
    currency: string;
    timezone: string;
  };
  actor: OrderActor;
  configVersion: number;
  configReady: boolean;
  modalities: PedidosModality[];
  onSiteMode: PedidosConfiguration['onSiteMode'];
  fulfillment: FulfillmentSettings;
  payments: PaymentPoliciesSettings;
  sla: SlaSettings;
  policy: PedidosOperationPolicy;
  orders: PedidosOrder[];
  addresses: PedidosCustomerAddress[];
  journal: PedidosPaymentJournalEntry[];
}

interface ResolvedScope {
  business: {
    id: string;
    name: string;
    currency: string;
    timezone: string;
  };
  actor: OrderActor;
  config: PedidosConfiguration;
  active: {
    version: number;
    profile: PedidosProfileId;
    modalities: PedidosModality[];
    onSiteMode: OnSiteMode;
    fulfillment: FulfillmentSettings;
    payments: PaymentPoliciesSettings;
    sla: SlaSettings;
  };
  policy: PedidosOperationPolicy;
}

export function normalizeIdempotencyKey(raw?: string): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  if (!IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
    throw new InvalidPedidosDataError({
      'idempotency-key': ['Idempotency-Key must be 8 to 64 characters using letters, numbers, hyphens, or underscores'],
    });
  }
  return trimmed;
}

function parseScheduledDate(raw?: string | null): Date | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new InvalidPedidosDataError({ scheduledFor: ['scheduledFor must be a valid ISO-8601 date'] });
  }
  return parsed;
}

/**
 * Operational application service for Pedidos: coordinates live authorization, optimistic concurrency,
 * per-business write serialization, idempotency replay/conflict checks, order lifecycle, customer addresses,
 * and append-only payment journal entries.
 */
@Injectable()
export class PedidosOperationService {
  constructor(
    private readonly access: BusinessAccessChecks,
    private readonly businesses: BusinessDirectory,
    private readonly configurations: PedidosConfigurationStore,
    private readonly orders: PedidosOrderRepository,
    private readonly addresses: PedidosAddressRepository,
    private readonly journal: PedidosPaymentJournalRepository,
    private readonly clock: Clock,
    private readonly writes: PedidosWrites,
    private readonly transactions: PedidosTransactions,
    private readonly boardLayouts: PedidosBoardLayoutRepository,
    @Optional() private readonly profiles?: AdministeredBusinessProfiles,
    @Optional() private readonly scheduleReader?: BusinessScheduleReader,
    @Optional() private readonly conversations?: PedidosConversationRepository,
  ) {}

  saveBoardLayout(caller: PedidosOperationCaller, expectedVersion: number, columns: OrderBoardColumn[]) {
    return this.writes.run(caller.businessId, async () => {
      if (caller.role !== 'admin') throw new PedidosOperationForbiddenError();
      const { actor, business } = await this.resolveScope(caller);
      return this.boardLayouts.save(business.id, expectedVersion, validateBoardLayout(columns), actor.email, this.clock.now());
    });
  }

  async listWorkspace(caller: PedidosOperationCaller): Promise<PedidosWorkspaceState> {
    const scope = await this.resolveScope(caller);
    const [orders, addresses, journal, boardLayout] = await Promise.all([
      this.orders.findByBusinessId(scope.business.id),
      this.addresses.findByBusinessId(scope.business.id),
      canActorCollectCash(scope.actor) ? this.journal.findByBusinessId(scope.business.id) : [],
      this.boardLayouts.get(scope.business.id),
    ]);
    return {
      business: scope.business,
      actor: scope.actor,
      boardLayout,
      configVersion: scope.policy.version,
      configReady: scope.config.readyAt !== null || scope.config.publishedSnapshot !== null,
      modalities: [...scope.active.modalities],
      onSiteMode: scope.active.onSiteMode,
      fulfillment: scope.active.fulfillment,
      payments: scope.active.payments,
      sla: scope.active.sla,
      policy: scope.policy,
      orders,
      addresses,
      journal,
    };
  }

  async listOrders(caller: PedidosOperationCaller): Promise<PedidosOrder[]> {
    const scope = await this.resolveScope(caller);
    return this.orders.findByBusinessId(scope.business.id);
  }

  async getOrder(
    caller: PedidosOperationCaller,
    orderId: string,
  ): Promise<{ order: PedidosOrder; journal: PedidosPaymentJournalEntry[] }> {
    const scope = await this.resolveScope(caller);
    const order = await this.requireOrder(scope.business.id, orderId);
    const journal = canActorCollectCash(scope.actor) ? await this.journal.findByOrderId(scope.business.id, order.id) : [];
    return { order, journal };
  }

  async verifyOrderCreation(caller: PedidosOperationCaller, rawKey?: string): Promise<PedidosOrder | null> {
    const key = normalizeIdempotencyKey(rawKey);
    if (!key) throw new InvalidPedidosDataError({ 'idempotency-key': ['Idempotency-Key is required'] });
    // Wait for any creation already queued here, without replaying its side effects.
    return this.writes.run(caller.businessId, async () => {
      const { actor, business } = await this.resolveScope(caller);
      requireActorStage(actor, 'confirmation', 'Confirmation permission is required to verify an order');
      return this.orders.findByIdempotencyKey(business.id, key);
    });
  }

  async createOrder(
    caller: PedidosOperationCaller,
    input: CreateOrderCommand,
    rawIdempotencyKey?: string,
  ): Promise<PedidosOrder> {
    const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
    const scheduledFor = parseScheduledDate(input.scheduledFor);
    const fingerprint = idempotencyKey
      ? fingerprintOf({
          action: 'create_order',
          payload: { ...input, scheduledFor: scheduledFor?.toISOString() ?? null },
        })
      : undefined;

    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);

      requireActorStage(scope.actor, 'confirmation', 'Confirmation permission is required to create an order');
      if (input.paid) requireCashPermission(scope.actor, 'Creating a paid order requires explicit cash permission');

      const create = async () => {
        if (idempotencyKey) {
          const existing = await this.orders.findByIdempotencyKey(scope.business.id, idempotencyKey);
          if (existing) {
            if (existing.idempotencyFingerprint !== fingerprint) {
              throw new PedidosIdempotencyConflictError();
            }
            await this.completeOrderCreation(existing, input, scope.actor);
            return existing;
          }
        }

        const now = this.clock.now();
        const draft = createOrderDomain(
          {
            businessId: scope.business.id,
            code: 'P-000',
            configVersion: scope.policy.version,
            currency: scope.business.currency,
            actor: scope.actor,
            policy: creationPolicy(scope.policy),
            ...(idempotencyKey ? { idempotencyKey, idempotencyFingerprint: fingerprint } : {}),
          },
          { ...input, scheduledFor },
          now,
        );

        if (input.conversationId) {
          const thread = await this.conversations?.find(scope.business.id, input.conversationId);
          if (!thread || thread.normalizedPhone !== conversationPhone(draft.customerPhone)) {
            throw new InvalidPedidosDataError({ conversationId: ['Order and conversation must belong to the same contact'] });
          }
          draft.conversationId = thread.id;
        }
        const code = await this.orders.nextOrderCode(scope.business.id);
        const saved = await this.orders.insert({ ...draft, code, receiptId: randomUUID() });
        await this.completeOrderCreation(saved, input, scope.actor);
        return saved;
      };
      return input.paid ? this.transactions.run(create) : create();
    });
  }

  /** Finish creation side effects on both the initial request and an idempotent retry. */
  private async completeOrderCreation(order: PedidosOrder, input: CreateOrderCommand, actor: OrderActor): Promise<void> {
    if (input.paid) {
      const key = `creation:${order.id}`;
      const existing = await this.journal.findByIdempotencyKey(order.businessId, key);
      if (!existing) {
        const reference = await this.journal.nextReference(order.businessId);
        const { journalEntry } = recordOrderPayment(
          { ...order, paid: false },
          { paid: true, paymentMethod: input.paymentMethod as OrderPaymentMethod, receivedAmount: input.paidWith },
          actor,
          reference,
          order.createdAt,
          { key, fingerprint: order.idempotencyFingerprint ?? fingerprintOf({ action: 'create_order', orderId: order.id }) },
        );
        await this.journal.insert({ ...journalEntry, orderVersion: 1 });
      }
    }
    if (order.modality === 'delivery' && order.address) {
      await this.addresses.upsert(buildCustomerAddress(order.businessId, {
        phone: order.customerPhone,
        customerName: order.customerName,
        address: order.address,
      }, order.createdAt));
    }
  }

  async transitionOrder(
    caller: PedidosOperationCaller,
    orderId: string,
    command: TransitionOrderCommand,
  ): Promise<PedidosOrder> {
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      const current = await this.requireOrder(scope.business.id, orderId);
      this.assertExpectedVersion(current, command.expectedVersion);

      const next = transitionOrderStage(
        current,
        command.toStage,
        scope.actor,
        this.clock.now(),
        command.note,
        undefined,
        { requirePrepaymentBeforePrep: scope.policy.requirePrepaymentBeforePrep },
      );
      return this.commitOrder(next, command.expectedVersion);
    });
  }

  async updateLogistics(
    caller: PedidosOperationCaller,
    orderId: string,
    command: UpdateLogisticsCommand,
  ): Promise<PedidosOrder> {
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      const current = await this.requireOrder(scope.business.id, orderId);
      this.assertExpectedVersion(current, command.expectedVersion);

      const next = updateOrderLogistics(current, command, scope.actor, this.clock.now());
      return this.commitOrder(next, command.expectedVersion);
    });
  }

  async scheduleOrder(
    caller: PedidosOperationCaller,
    orderId: string,
    command: ScheduleOrderCommand,
  ): Promise<PedidosOrder> {
    const scheduledFor = parseScheduledDate(command.scheduledFor);
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      const current = await this.requireOrder(scope.business.id, orderId);
      this.assertExpectedVersion(current, command.expectedVersion);

      const next = scheduleOrActivateOrder(current, scheduledFor, scope.actor, this.clock.now());
      return this.commitOrder(next, command.expectedVersion);
    });
  }

  async recordDeliveryFailure(
    caller: PedidosOperationCaller,
    orderId: string,
    command: RecordDeliveryFailureCommand,
  ): Promise<PedidosOrder> {
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      const current = await this.requireOrder(scope.business.id, orderId);
      this.assertExpectedVersion(current, command.expectedVersion);

      const next = recordOrderDeliveryFailure(current, command, scope.actor, this.clock.now());
      return this.commitOrder(next, command.expectedVersion);
    });
  }

  private async incidentScope(caller: PedidosOperationCaller) {
    const scope = await this.resolveScope(caller);
    if (!canActorHandleStage(scope.actor, 'confirmation') && !canActorHandleStage(scope.actor, 'dispatch')) {
      throw new PedidosOperationForbiddenError('Confirmation or dispatch permission is required for incidents');
    }
    return scope;
  }

  async listIncidents(caller: PedidosOperationCaller) {
    const { business } = await this.incidentScope(caller);
    const orders = await this.orders.findWithIncidents(business.id);
    return orders.flatMap(order => order.deliveryAttempts.map(attempt => projectIncident(order, attempt)))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  private async incidentOrder(businessId: string, id: string) {
    const order = await this.orders.findByIncidentId(businessId, id);
    if (!order) throw new PedidosOrderNotFoundError();
    return order;
  }

  async getIncident(caller: PedidosOperationCaller, id: string) {
    const { business } = await this.incidentScope(caller);
    const order = await this.incidentOrder(business.id, id);
    return projectIncident(order, requireAttempt(order, id));
  }

  openIncident(caller: PedidosOperationCaller, id: string, command: { expectedVersion: number }) {
    return this.changeIncident(caller, id, command.expectedVersion);
  }

  resolveIncident(caller: PedidosOperationCaller, id: string, command: ResolveIncidentInput & { expectedVersion: number }) {
    return this.changeIncident(caller, id, command.expectedVersion, command);
  }

  private changeIncident(caller: PedidosOperationCaller, id: string, expectedVersion: number, input?: ResolveIncidentInput) {
    return this.writes.run(caller.businessId, async () => {
      const { business, actor } = await this.incidentScope(caller);
      const current = await this.incidentOrder(business.id, id);
      this.assertExpectedVersion(current, expectedVersion);
      const now = this.clock.now();
      const next = input
        ? resolveOrderIncident(current, id, input, actor, now, business.timezone)
        : openOrderIncident(current, id, now);
      const order = next === current ? current : await this.commitOrder(next, expectedVersion);
      return { order, incident: projectIncident(order, requireAttempt(order, id)) };
    });
  }

  async closeDelivery(
    caller: PedidosOperationCaller,
    orderId: string,
    command: CloseDeliveryCommand,
    rawIdempotencyKey?: string,
  ): Promise<{ order: PedidosOrder; journalEntry?: PedidosPaymentJournalEntry }> {
    const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
    const fingerprint = idempotencyKey
      ? fingerprintOf({
          action: 'close_delivery',
          orderId,
          receivedAmount: command.receivedAmount ?? null,
          recipientName: command.recipientName?.trim() ?? null,
          cashCustodian: command.cashCustodian?.trim() ?? null,
          note: command.note?.trim() ?? null,
        })
      : undefined;

    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      requireActorStage(scope.actor, 'dispatch', 'Dispatch permission is required to close delivery');

      const result = await this.transactions.run(async () => {
        if (idempotencyKey) {
          const existingEntry = await this.journal.findByIdempotencyKey(scope.business.id, idempotencyKey);
          if (existingEntry) {
            if (existingEntry.idempotencyFingerprint !== fingerprint) {
              throw new PedidosIdempotencyConflictError();
            }
            if (existingEntry.expectedAmount > 0) {
              requireCashPermission(scope.actor, 'Cash collection requires explicit cash permission');
            }
            const existingOrder = await this.requireOrder(scope.business.id, existingEntry.orderId);
            return { order: existingOrder, journalEntry: existingEntry };
          }
        }

        const current = await this.requireOrder(scope.business.id, orderId);
        this.assertExpectedVersion(current, command.expectedVersion);

        const now = this.clock.now();
        const idempotencyMeta = idempotencyKey ? { key: idempotencyKey, fingerprint: fingerprint! } : undefined;

        // Validate business rules before allocating a sequential receipt reference.
        closeOrderDelivery(current, command, scope.actor, 'COB-0000', now, idempotencyMeta);
        checkPaymentJournal(current, await this.journal.findByOrderId(scope.business.id, current.id));

        const reference = await this.journal.nextReference(scope.business.id);
        const { order: nextOrder, journalEntry } = closeOrderDelivery(
          current,
          command,
          scope.actor,
          reference,
          now,
          idempotencyMeta,
        );

        const savedOrder = await this.commitOrder(nextOrder, command.expectedVersion);
        const savedEntry = await this.journal.insert(journalEntry);
        return { order: savedOrder, journalEntry: savedEntry };
      });
      return canActorCollectCash(scope.actor) ? result : { order: result.order };
    });
  }

  async recordPayment(
    caller: PedidosOperationCaller,
    orderId: string,
    command: RecordPaymentCommand,
    rawIdempotencyKey?: string,
  ): Promise<{ order: PedidosOrder; journalEntry: PedidosPaymentJournalEntry }> {
    const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
    const fingerprint = idempotencyKey
      ? fingerprintOf({
          action: command.refund ? 'record_refund' : 'record_payment',
          orderId,
          paid: command.paid,
          paymentMethod: command.paymentMethod ?? null,
          receivedAmount: command.receivedAmount ?? null,
          cashCustodian: command.cashCustodian?.trim() ?? null,
          note: command.note?.trim() ?? null,
        })
      : undefined;

    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      requireCashPermission(scope.actor, 'Recording payments requires explicit cash permission');

      return this.transactions.run(async () => {
        if (idempotencyKey) {
          const existingEntry = await this.journal.findByIdempotencyKey(scope.business.id, idempotencyKey);
          if (existingEntry) {
            if (existingEntry.idempotencyFingerprint !== fingerprint) {
              throw new PedidosIdempotencyConflictError();
            }
            const existingOrder = await this.requireOrder(scope.business.id, existingEntry.orderId);
            return { order: existingOrder, journalEntry: existingEntry };
          }
        }

        const current = await this.requireOrder(scope.business.id, orderId);
        this.assertExpectedVersion(current, command.expectedVersion);

        const now = this.clock.now();
        const idempotencyMeta = idempotencyKey ? { key: idempotencyKey, fingerprint: fingerprint! } : undefined;

        const preview = recordOrderPayment(current, command, scope.actor, 'COB-0000', now, idempotencyMeta);
        const entries = await this.journal.findByOrderId(scope.business.id, current.id);
        const originalReference = checkPaymentJournal(current, entries);
        const reference = await this.journal.nextReference(scope.business.id);
        const savedOrder = await this.commitOrder(preview.order, command.expectedVersion);
        const savedEntry = await this.journal.insert({
          ...preview.journalEntry, reference, ...(originalReference ? { originalReference } : {}),
        });
        return { order: savedOrder, journalEntry: savedEntry };
      });
    });
  }

  async cancelOrder(
    caller: PedidosOperationCaller,
    orderId: string,
    command: CancelOrderCommand,
  ): Promise<PedidosOrder> {
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      const current = await this.requireOrder(scope.business.id, orderId);
      this.assertExpectedVersion(current, command.expectedVersion);

      const next = cancelOrderDomain(current, command, scope.actor, this.clock.now(), undefined, {
        cancellationLimit: scope.policy.cancellationLimit,
      });
      return this.commitOrder(next, command.expectedVersion);
    });
  }

  async listAddresses(caller: PedidosOperationCaller, phone?: string): Promise<PedidosCustomerAddress[]> {
    const scope = await this.resolveScope(caller);
    const normalizedPhone = phone ? normalizePhoneDigits(phone) : undefined;
    return this.addresses.findByBusinessId(
      scope.business.id,
      normalizedPhone && normalizedPhone.length > 0 ? normalizedPhone : undefined,
    );
  }

  async upsertAddress(
    caller: PedidosOperationCaller,
    input: UpsertCustomerAddressInput,
  ): Promise<PedidosCustomerAddress> {
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.resolveScope(caller);
      if (!canActorHandleStage(scope.actor, 'confirmation') && !canActorHandleStage(scope.actor, 'dispatch')) {
        throw new PedidosOperationForbiddenError('Confirmation or dispatch permission is required to save an address');
      }
      const address = buildCustomerAddress(scope.business.id, input, this.clock.now());
      return this.addresses.upsert(address);
    });
  }

  async listJournal(caller: PedidosOperationCaller, orderId?: string): Promise<PedidosPaymentJournalEntry[]> {
    const scope = await this.resolveScope(caller);
    requireCashPermission(scope.actor, 'Reading the payment journal requires explicit cash permission');
    if (orderId) {
      await this.requireOrder(scope.business.id, orderId);
      return this.journal.findByOrderId(scope.business.id, orderId);
    }
    return this.journal.findByBusinessId(scope.business.id);
  }

  async requireConversationAccess(caller: PedidosOperationCaller, adminOnly = false) {
    const { actor, business, config, policy } = await this.resolveScope(caller);
    requireActorStage(actor, 'confirmation', 'Confirmation permission is required for conversations');
    if (adminOnly && actor.role !== 'admin') {
      throw new PedidosOperationForbiddenError('Only administrators can configure conversations');
    }
    return {
      actor: { id: actor.id ?? 'admin', name: actor.name },
      business,
      profile: policy.profile,
      paymentMethods: policy.paymentMethods,
      operators: config.operators.filter(operator => operator.stages.includes('confirmation')),
    };
  }

  async requirePickupAccess(caller: PedidosOperationCaller): Promise<OrderActor> {
    const { actor } = await this.resolveScope(caller);
    requireActorStage(actor, 'dispatch', 'Dispatch permission is required to manage pickups');
    return actor;
  }

  private async resolveScope(caller: PedidosOperationCaller): Promise<ResolvedScope> {
    const email = normalizeEmail(caller.email);
    if (caller.role === 'admin') {
      await this.access.requireAdministrator(email, caller.businessId, PEDIDOS_MODULE_ID);
    } else {
      await this.access.requireOperator(email, caller.businessId, PEDIDOS_MODULE_ID);
    }

    const { business, currency, timezone, config, active, policy } = await this.businessPolicy(caller.businessId);

    if (caller.role === 'admin') {
      return {
        business: { id: business.id, name: business.name, currency, timezone },
        actor: {
          name: business.boss.name,
          email,
          role: 'admin',
          stages: [...OPERATOR_STAGES] as OperatorStage[],
          canCollectCash: true,
        },
        config,
        active,
        policy,
      };
    }

    const operator = config.operators.find((candidate) => candidate.email === email);
    if (!operator || operator.stages.length === 0) {
      throw new PedidosOperationForbiddenError('Operator access to Pedidos has been revoked');
    }

    return {
      business: { id: business.id, name: business.name, currency, timezone },
      actor: {
        id: operator.id,
        name: operator.name,
        email: operator.email,
        role: 'operator',
        stages: [...operator.stages],
        canCollectCash: Boolean(operator.canCollectCash),
      },
      config,
      active,
      policy,
    };
  }

  async publishedPolicy(businessId: string) {
    const { business, currency, policy } = await this.businessPolicy(businessId, true);
    return { name: business.name, currency, policy };
  }

  private async businessPolicy(businessId: string, storefront = false) {
    const [business, storedConfig] = await Promise.all([
      this.businesses.find(businessId),
      this.configurations.findByBusinessId(businessId),
    ]);

    if (!business || business.status !== 'active') {
      throw new PedidosBusinessNotFoundError();
    }
    if (!business.modules.includes(PEDIDOS_MODULE_ID)) {
      throw new PedidosNotEnabledError();
    }

    if (!storedConfig?.publishedSnapshot && !storedConfig?.readyAt) {
      if (storefront) throw new PedidosBusinessNotFoundError();
      throw new PedidosIncompleteError({ publication: ['Publish the configuration before opening operations'] });
    }

    const profile = this.profiles ? await this.profiles.find(business.boss.email, business.id) : null;
    const currency = profile?.currency ?? FALLBACK_CURRENCY;
    const timezone = business.timezone ?? profile?.timezone ?? FALLBACK_TIMEZONE;

    const config = storedConfig;
    const schedule = this.scheduleReader
      ? await this.scheduleReader.forModule(business.id, PEDIDOS_MODULE_ID, timezone)
      : null;
    const openNow = schedule?.openNow ?? true;

    const snapshot = config.publishedSnapshot;
    const active = snapshot ?? config;
    const policy: PedidosOperationPolicy = {
      workflow: snapshot || config.readyAt ? {
        mode: active.fulfillment.confirmationMode,
        riskThresholdActive: active.fulfillment.riskThresholdActive,
        maxShippingCostRisk: active.fulfillment.maxShippingCostRisk,
        requireTransferReceipt: active.payments.requireTransferReceipt,
        expiryAction: active.payments.confirmationExpiryAction,
        confirmationMinutes: active.sla.confirmationMinutes,
        preparationMinutes: active.sla.preparationMinutes,
        urgencyThresholdMinutes: active.sla.urgencyThresholdMinutes,
      } : undefined,
      version: active.version,
      profile: active.profile,
      modalities: [...active.modalities],
      onSiteMode: active.onSiteMode,
      hasOwnCourier: active.fulfillment.hasOwnCourier,
      carriers: active.fulfillment.carriers.map((carrier) => ({ ...carrier })),
      shippingPricingMode: active.fulfillment.shippingPricingMode,
      flatShippingFee: active.fulfillment.flatShippingFee,
      freeShippingThreshold: active.fulfillment.freeShippingThreshold,
      minimumOrderActive: active.fulfillment.minimumOrderActive,
      minimumOrderAmount: active.fulfillment.minimumOrderAmount,
      paymentMethods: [...active.payments.methods],
      allowedOrderPaymentMethods: mapConfigPaymentMethodsToOrderMethods(active.payments.methods),
      requirePrepaymentBeforePrep: active.payments.requirePrepaymentBeforePrep,
      cancellationLimit: active.payments.cancellationLimit,
      outOfHoursPolicy: active.sla.outOfHoursPolicy,
      outOfHoursAutoReply: active.sla.outOfHoursAutoReply,
      outOfHoursMessage: active.sla.outOfHoursMessage,
      openNow,
      usingPublishedSnapshot: snapshot !== null,
    };

    return { business, currency, timezone, config, active, policy };
  }

  private async requireOrder(businessId: string, orderId: string): Promise<PedidosOrder> {
    const order = await this.orders.findById(businessId, orderId);
    if (!order) throw new PedidosOrderNotFoundError();
    return order;
  }

  private assertExpectedVersion(order: PedidosOrder, expectedVersion: number): void {
    if (order.version !== expectedVersion) {
      throw new StalePedidosOrderError();
    }
  }

  private async commitOrder(next: PedidosOrder, expectedVersion: number): Promise<PedidosOrder> {
    const saved = await this.orders.replace(next, expectedVersion);
    if (!saved) throw new StalePedidosOrderError();
    return saved;
  }
}

export function creationPolicy(policy: PedidosOperationPolicy) {
  return {
    modalities: policy.modalities,
    workflow: policy.workflow,
    allowedPaymentMethods: policy.allowedOrderPaymentMethods,
    shippingPricingMode: policy.shippingPricingMode,
    flatShippingFee: policy.flatShippingFee,
    freeShippingThreshold: policy.freeShippingThreshold,
    minimumOrderActive: policy.minimumOrderActive,
    minimumOrderAmount: policy.minimumOrderAmount,
    outOfHoursPolicy: policy.outOfHoursPolicy,
    outOfHoursAutoReply: policy.outOfHoursAutoReply,
    outOfHoursMessage: policy.outOfHoursMessage,
    openNow: policy.openNow,
  };
}
