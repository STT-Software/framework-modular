import { Injectable } from '@nestjs/common';

@Injectable()
export class AgendamientoWrites {
  private readonly pending = new Map<string, Promise<unknown>>();

  // MongoDB standalone cannot commit a schedule and its appointments together.
  // Serialize writes for the same business within the API process.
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
