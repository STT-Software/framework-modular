import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import { ConcurrentPedidosChangeError } from '../domain/errors';
import { runAnalysis } from '../domain/opportunity';
import { PedidosConversationRepository } from '../domain/pedidos-conversation.repository';
import { PedidosWrites } from './pedidos-writes';

@Injectable()
export class PipelineAutomationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PipelineAutomationWorker.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    private readonly repository: PedidosConversationRepository,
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
      for (const job of await this.repository.dueAnalyses(this.clock.now())) {
        const { businessId, id, version } = job;
        try {
          await this.writes.run(businessId, async () => {
            const thread = await this.repository.find(businessId, id);
            if (!thread?.automation || thread.version !== version) return;
            const business = await this.businesses.find(businessId);
            const settings = await this.repository.getAssistance(businessId);
            if (business?.status === 'active' && business.modules.includes('pedidos') &&
                runAnalysis(thread, settings, this.clock.now())) {
              await this.repository.commitAnalysis(thread, settings.version);
            } else {
              await this.repository.discardAnalysis(businessId, id, version);
            }
          });
        } catch (error) {
          if (!(error instanceof ConcurrentPedidosChangeError)) this.logger.warn('Pipeline analysis failed. Will retry.');
        }
      }
    } catch {
      this.logger.warn('Unable to read pending pipeline analyses.');
    } finally {
      this.busy = false;
    }
  }
}
