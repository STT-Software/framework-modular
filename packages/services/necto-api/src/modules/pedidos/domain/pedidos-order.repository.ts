import type { IncidentOrder } from './order-incidents';
import type { PedidosOrder } from './order';

export interface ScheduledOrderRef {
  businessId: string;
  id: string;
  scheduledFor: Date;
}

export interface ExpiringOrderRef {
  businessId: string;
  id: string;
  dueAt: Date;
}

export const SCHEDULED_BATCH_SIZE = 50;

/** Persistence port for operational Pedidos orders, isolated by `businessId`. */
export abstract class PedidosOrderRepository {
  /** Atomically allocates the next sequential code for the business (e.g. `P-001`). */
  abstract nextOrderCode(businessId: string): Promise<string>;
  abstract findByBusinessId(businessId: string): Promise<PedidosOrder[]>;
  abstract findDueScheduled(now: Date, limit?: number, after?: ScheduledOrderRef): Promise<ScheduledOrderRef[]>;
  abstract findExpiredConfirmations(now: Date, limit: number, after?: ExpiringOrderRef): Promise<ExpiringOrderRef[]>;
  abstract findWithIncidents(businessId: string): Promise<IncidentOrder[]>;
  abstract findByIncidentId(businessId: string, incidentId: string): Promise<PedidosOrder | null>;
  abstract findByReceiptId(businessId: string, receiptId: string): Promise<PedidosOrder | null>;
  abstract findById(businessId: string, orderId: string): Promise<PedidosOrder | null>;
  abstract findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosOrder | null>;
  abstract insert(order: PedidosOrder): Promise<PedidosOrder>;
  /**
   * Atomically replaces the order only when its stored version matches `expectedVersion`, incrementing version by 1.
   * Returns `null` when the version has diverged or the order no longer exists.
   */
  abstract replace(order: PedidosOrder, expectedVersion: number): Promise<PedidosOrder | null>;
}
