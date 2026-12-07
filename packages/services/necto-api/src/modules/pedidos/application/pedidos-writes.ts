import { Injectable } from '@nestjs/common';

@Injectable()
export class PedidosWrites {
  private readonly pending = new Map<string, Promise<unknown>>();

  /**
   * Serializes operational writes for the same business within this API process so order state transitions,
   * receipt allocations, and payment journal appends stay consistent on standalone MongoDB instances.
   */
  async run<T>(businessId: string, action: () => Promise<T>): Promise<T> {
    const previous = this.pending.get(businessId);
    const next = previous ? previous.then(action, action) : Promise.resolve().then(action);
    this.pending.set(businessId, next);
    try {
      return await next;
    } finally {
      if (this.pending.get(businessId) === next) this.pending.delete(businessId);
    }
  }
}
