import type { IncidentOrder } from './order-incidents';
import type { PedidosOrder } from './order';

/** Persistence port for operational Pedidos orders, isolated by `businessId`. */
export abstract class PedidosOrderRepository {
  /** Atomically allocates the next sequential code for the business (e.g. `P-001`). */
  abstract nextOrderCode(businessId: string): Promise<string>;
  abstract findByBusinessId(businessId: string): Promise<PedidosOrder[]>;
  abstract findWithIncidents(businessId: string): Promise<IncidentOrder[]>;
  abstract findByIncidentId(businessId: string, incidentId: string): Promise<PedidosOrder | null>;
  abstract findById(businessId: string, orderId: string): Promise<PedidosOrder | null>;
  abstract findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosOrder | null>;
  abstract insert(order: PedidosOrder): Promise<PedidosOrder>;
  /**
   * Atomically replaces the order only when its stored version matches `expectedVersion`, incrementing version by 1.
   * Returns `null` when the version has diverged or the order no longer exists.
   */
  abstract replace(order: PedidosOrder, expectedVersion: number): Promise<PedidosOrder | null>;
}
