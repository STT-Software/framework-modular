import type { ChannelConfigState, Conversation, ConversationChannel } from './conversation';

export abstract class PedidosConversationRepository {
  abstract list(businessId: string): Promise<Conversation[]>;
  abstract find(businessId: string, id: string): Promise<Conversation | null>;
  abstract findContact(businessId: string, normalizedPhone: string, channel?: ConversationChannel): Promise<Conversation | null>;
  abstract save(thread: Conversation): Promise<Conversation>;
  abstract getConfig(businessId: string): Promise<ChannelConfigState>;
  abstract updateConfig(businessId: string, patch: Partial<ChannelConfigState>): Promise<ChannelConfigState>;
}
