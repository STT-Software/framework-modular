import { Schema } from 'mongoose';
import { CHANNELS, type ChannelConfigState, type Conversation } from '../domain/conversation';

export const CONVERSATION_MODEL = 'PedidosConversation';
export const CONFIG_MODEL = 'PedidosConversationConfig';
export type ConfigRecord = { businessId: string; config: ChannelConfigState };

const embedded = { _id: false, strict: 'throw' } as const;
const required = { type: String, required: true };
const message = new Schema({
  id: required, conversationId: required, author: required, authorName: String, text: String,
  createdAt: Date, isInternalNote: Boolean, wamid: String, read: Boolean, orderId: String,
  traceability: new Schema({
    flow: String, moduleTag: String, suggestedAction: String, confidence: Number, orderId: String,
  }, embedded),
}, embedded);
const event = new Schema({
  id: required, conversationId: required, kind: required, text: String, createdAt: Date,
}, embedded);

export const ConversationSchema = new Schema<Conversation>({
  id: required, businessId: required, normalizedPhone: required,
  channel: { ...required, enum: CHANNELS },
  contact: new Schema({
    name: required, phone: required, lid: String, avatarColor: String, address: String, notes: String,
  }, embedded),
  status: required, attentionMode: required, assignedOperatorId: String, assignedOperatorName: String,
  needsAttention: Boolean, aiActive: Boolean, unreadCount: Number, starred: Boolean,
  lastActivityAt: Date, createdAt: Date, updatedAt: Date, version: Number,
  messages: [message], events: [event],
  pipelineOverride: new Schema({ stage: required, autoSnapshot: required }, embedded),
  crmStageOverride: String,
}, { collection: 'pedidos_conversations', versionKey: false, strict: 'throw' });

ConversationSchema.index({ businessId: 1, id: 1 }, { unique: true });
ConversationSchema.index({ businessId: 1, lastActivityAt: -1 });
ConversationSchema.index({ businessId: 1, normalizedPhone: 1, channel: 1 }, { unique: true });

const config = new Schema<ChannelConfigState>({
  modelName: String,
  temperature: Number,
  maxTokens: Number,
  assistantName: String,
  personality: String,
  treatment: String,
  responseStyle: String,
  faqs: [new Schema({ id: String, question: String, answer: String }, embedded)],
  templates: [new Schema({ id: String, key: String, label: String, text: String }, embedded)],
  workDays: [String],
  useEmojis: Boolean,
  autoEscalateClaims: Boolean,
  autoQuoteServices: Boolean,
  businessHoursEnabled: Boolean,
  masterAutoReply: Boolean,
  whatsappConnected: Boolean,
  instructions: String,
  welcomeMessage: String,
  handoffRules: String,
  guardrails: String,
  servicesNote: String,
  outOfHoursMessage: String,
  whatsappNumber: String,
  knowledgeNotes: String,
  openTime: String,
  closeTime: String,
}, embedded);

export const ConversationConfigSchema = new Schema<ConfigRecord>({
  businessId: required, config: { type: config, required: true },
}, { collection: 'pedidos_conversation_configs', versionKey: false, strict: 'throw' });
ConversationConfigSchema.index({ businessId: 1 }, { unique: true });
