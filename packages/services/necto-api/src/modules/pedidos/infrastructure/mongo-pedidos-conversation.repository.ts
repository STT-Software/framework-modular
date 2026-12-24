import type { AssistanceSettings } from '../domain/opportunity-types';
import type { PipelineLayout } from '../domain/pipeline';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { ChannelConfigState, Conversation, ConversationChannel } from '../domain/conversation';
import { DEFAULT_CHANNEL_CONFIG, LOCAL_CHANNEL } from '../domain/conversation-config';
import { ConcurrentPedidosChangeError } from '../domain/errors';
import { PedidosConversationRepository } from '../domain/pedidos-conversation.repository';
import { CONFIG_MODEL, CONVERSATION_MODEL, type ConfigRecord } from './pedidos-conversation.schema';

@Injectable()
export class MongoPedidosConversationRepository extends PedidosConversationRepository implements OnModuleInit {
  constructor(
    @InjectModel(CONVERSATION_MODEL) private readonly threads: Model<Conversation>,
    @InjectModel(CONFIG_MODEL) private readonly configs: Model<ConfigRecord>,
  ) {
    super();
  }

  async onModuleInit() {
    await Promise.all([this.threads.init(), this.configs.init()]);
  }

  async list(businessId: string) {
    return this.threads.find({ businessId }, { _id: 0 }).sort({ lastActivityAt: -1 }).lean<Conversation[]>();
  }

  async find(businessId: string, id: string) {
    return this.threads.findOne({ businessId, id }, { _id: 0 }).lean<Conversation | null>();
  }

  async findLinkedOrder(businessId: string, orderId: string) {
    return this.threads.findOne({ businessId, opportunityOrderIds: orderId }, { _id: 0 }).lean<Conversation | null>();
  }

  async findContact(businessId: string, normalizedPhone: string, channel?: ConversationChannel) {
    return this.threads.findOne({ businessId, normalizedPhone, ...(channel ? { channel } : {}) }, { _id: 0 })
      .sort({ lastActivityAt: -1 }).lean<Conversation | null>();
  }

  async save(thread: Conversation) {
    const { businessId, id, version } = thread;
    const opportunityOrderIds = thread.opportunities?.flatMap(item => item.orderId ? [item.orderId] : []);
    const next = { ...thread, opportunityOrderIds, version: version + 1 };
    try {
      if (version === 0) {
        await this.threads.create(next);
      } else {
        const result = await this.threads.replaceOne({ businessId, id, version }, next, { runValidators: true });
        if (!result.matchedCount) throw new ConcurrentPedidosChangeError();
      }
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 11000) throw new ConcurrentPedidosChangeError();
      throw error;
    }
    return next;
  }

  async dueAnalyses(now: Date) {
    return this.threads.find({ 'automation.dueAt': { $lte: now } }, { _id: 0, businessId: 1, id: 1, version: 1 })
      .sort({ 'automation.dueAt': 1 }).limit(50).lean().exec();
  }

  async discardAnalysis(businessId: string, id: string, version: number) {
    await this.threads.updateOne({ businessId, id, version }, { $unset: { automation: 1 } });
  }

  async commitAnalysis(thread: Conversation, settingsVersion: number) {
    // A settings write in the same transaction fences concurrent disable/reconfigure requests across replicas.
    const { businessId, id, version } = thread;
    await this.threads.db.transaction(async session => {
      const guarded = await this.configs.updateOne({
        businessId, 'assistance.version': settingsVersion, 'assistance.enabled': true,
      }, { $inc: { automationRevision: 1 } }, { session });
      if (!guarded.matchedCount) throw new ConcurrentPedidosChangeError();
      const result = await this.threads.updateOne({
        businessId, id, version, 'automation.threadVersion': version,
      }, {
        $set: { opportunities: thread.opportunities, updatedAt: thread.updatedAt },
        $unset: { automation: 1 }, $inc: { version: 1 },
      }, { session, runValidators: true });
      if (!result.matchedCount) throw new ConcurrentPedidosChangeError();
    });
  }

  async getAssistance(businessId: string) {
    const stored = await this.configs.findOne({ businessId }, { assistance: 1 }).lean();
    return stored?.assistance ?? { enabled: false, version: 0 };
  }

  async saveAssistance(businessId: string, settings: AssistanceSettings) {
    const next = { ...settings, version: settings.version + 1 };
    await this.publish(businessId, 'assistance', settings.version, next);
    return next;
  }

  async getLayout(businessId: string) {
    const stored = await this.configs.findOne({ businessId }, { layout: 1 }).lean<ConfigRecord | null>();
    return stored?.layout ?? null;
  }

  async saveLayout(businessId: string, layout: PipelineLayout) {
    const next = { ...layout, version: layout.version + 1 };
    await this.publish(businessId, 'layout', layout.version, next);
    return next;
  }

  private async publish(businessId: string, field: 'layout' | 'assistance', version: number, next: PipelineLayout | AssistanceSettings) {
    try {
      const result = await this.configs.updateOne({
        businessId, [field + '.version']: version || { $exists: false },
      }, { $set: { [field]: next }, $setOnInsert: { config: {} } }, {
        upsert: version === 0, runValidators: true, setDefaultsOnInsert: false,
      });
      if (!result.matchedCount && !result.upsertedCount) throw new ConcurrentPedidosChangeError();
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 11000) throw new ConcurrentPedidosChangeError();
      throw error;
    }
  }

  async getConfig(businessId: string) {
    const stored = await this.configs.findOne({ businessId }).lean<ConfigRecord | null>();
    return { ...structuredClone(DEFAULT_CHANNEL_CONFIG), ...stored?.config, ...LOCAL_CHANNEL };
  }

  async updateConfig(businessId: string, patch: Partial<ChannelConfigState>) {
    // Keep partial edits atomic while correcting legacy provider flags on every configuration write.
    const changes = Object.fromEntries(Object.entries({ ...patch, ...LOCAL_CHANNEL }).map(([field, value]) => [`config.${field}`, value]));
    await this.configs.updateOne({ businessId }, { $set: changes }, {
      upsert: true, runValidators: true, setDefaultsOnInsert: false,
    });
    return this.getConfig(businessId);
  }
}
