import type { PedidosPaymentJournalEntry } from './order';

/** Append-only persistence port for Pedidos payment receipts and cash closings, isolated by `businessId`. */
export abstract class PedidosPaymentJournalRepository {
  /** Atomically allocates the next sequential receipt reference for the business (e.g. `COB-0001`). */
  abstract nextReference(businessId: string): Promise<string>;
  abstract findByBusinessId(businessId: string): Promise<PedidosPaymentJournalEntry[]>;
  abstract findByOrderId(businessId: string, orderId: string): Promise<PedidosPaymentJournalEntry[]>;
  abstract findByIdempotencyKey(businessId: string, idempotencyKey: string): Promise<PedidosPaymentJournalEntry | null>;
  abstract insert(entry: PedidosPaymentJournalEntry): Promise<PedidosPaymentJournalEntry>;
}
