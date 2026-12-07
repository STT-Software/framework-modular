import type { PedidosCustomerAddress } from './order';

/** Persistence port for reusable customer delivery addresses, isolated by `businessId`. */
export abstract class PedidosAddressRepository {
  abstract findByBusinessId(businessId: string, normalizedPhone?: string): Promise<PedidosCustomerAddress[]>;
  abstract upsert(address: PedidosCustomerAddress): Promise<PedidosCustomerAddress>;
}
