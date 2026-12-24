import type { AssistanceSettings } from './opportunity-types';
import type { PipelineLayout } from './pipeline';
import type { ChannelConfigState, Conversation, ConversationChannel } from './conversation';

export abstract class PedidosConversationRepository {
  abstract dueAnalyses(now: Date): Promise<{ businessId: string; id: string; version: number }[]>;
  abstract discardAnalysis(businessId: string, id: string, version: number): Promise<void>;
  abstract commitAnalysis(thread: Conversation, settingsVersion: number): Promise<void>;
  abstract getAssistance(businessId: string): Promise<AssistanceSettings>;
  abstract saveAssistance(businessId: string, settings: AssistanceSettings): Promise<AssistanceSettings>;
  abstract getLayout(businessId: string): Promise<PipelineLayout | null>;
  abstract saveLayout(businessId: string, layout: PipelineLayout): Promise<PipelineLayout>;
  abstract list(businessId: string): Promise<Conversation[]>;
  abstract find(businessId: string, id: string): Promise<Conversation | null>;
  abstract findLinkedOrder(businessId: string, orderId: string): Promise<Conversation | null>;
  abstract findContact(businessId: string, normalizedPhone: string, channel?: ConversationChannel): Promise<Conversation | null>;
  abstract save(thread: Conversation): Promise<Conversation>;
  abstract getConfig(businessId: string): Promise<ChannelConfigState>;
  abstract updateConfig(businessId: string, patch: Partial<ChannelConfigState>): Promise<ChannelConfigState>;
}
