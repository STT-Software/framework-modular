import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import { activateDueScheduledOrder } from '../domain/order-operations';
import { PedidosOrderRepository, SCHEDULED_BATCH_SIZE, type ScheduledOrderRef } from '../domain/pedidos-order.repository';
import { PedidosWrites } from './pedidos-writes';

@Injectable()
export class ScheduledOrdersWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScheduledOrdersWorker.name);
  private timer?: NodeJS.Timeout;
  private busy = false;
  private after?: ScheduledOrderRef;

  constructor(
    private readonly orders: PedidosOrderRepository,
    private readonly businesses: BusinessDirectory,
    private readonly writes: PedidosWrites,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 10_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const due = await this.orders.findDueScheduled(this.clock.now(), SCHEDULED_BATCH_SIZE, this.after);
      // Advance past full batches even when every business in them is paused.
      this.after = due.length === SCHEDULED_BATCH_SIZE ? due.at(-1) : undefined;
      for (const { businessId, id } of due) {
        try {
          await this.writes.run(businessId, async () => {
            const current = await this.orders.findById(businessId, id);
            if (!current) return;
            const business = await this.businesses.find(businessId);
            if (business?.status !== 'active' || !business.modules.includes('pedidos')) return;

            const next = activateDueScheduledOrder(current, this.clock.now());
            if (next) await this.orders.replace(next, current.version);
          });
        } catch {
          this.logger.warn(`Unable to activate scheduled order ${id} for business ${businessId}. Will retry.`);
        }
      }
    } catch {
      this.logger.warn('Unable to read due scheduled orders.');
    } finally {
      this.busy = false;
    }
  }
}
