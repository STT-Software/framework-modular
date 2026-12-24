import type { AssistanceSettings } from '../domain/opportunity-types';
import type { PipelineLayout } from '../domain/pipeline';
import { Schema } from 'mongoose';
import { CHANNELS, PIPELINE_STAGES, type ChannelConfigState, type Conversation } from '../domain/conversation';

export const CONVERSATION_MODEL = 'PedidosConversation';
export const CONFIG_MODEL = 'PedidosConversationConfig';
export type ConfigRecord = { automationRevision?: number; businessId: string; config: ChannelConfigState; layout?: PipelineLayout; assistance?: AssistanceSettings };

const embedded = { _id: false, strict: 'throw' } as const;
const required = { type: String, required: true };
const message = new Schema({
  id: required, conversationId: required, author: required, authorName: String, text: String,
  createdAt: Date, isInternalNote: Boolean, wamid: String, orderEventKey: String, read: Boolean, orderId: String,
  traceability: new Schema({
    flow: String, moduleTag: String, suggestedAction: String, confidence: Number, orderId: String,
  }, embedded),
}, embedded);
const event = new Schema({
  id: required, conversationId: required, kind: required, text: String, createdAt: Date,
}, embedded);

const participant = new Schema({ id: required, name: required }, embedded);
const opportunityState = {
  stage: { ...required, enum: PIPELINE_STAGES },
  suggestedStage: { type: String, enum: PIPELINE_STAGES },
  assistancePaused: Boolean,
  manual: { type: Boolean, required: true },
  owner: participant,
  nextAction: new Schema({ text: required, dueAt: { type: Date, required: true } }, embedded),
  orderId: String, estimate: Number,
  outcome: { ...required, enum: ['open', 'won', 'lost'] },
};
const snapshot = new Schema(opportunityState, embedded);
const opportunity = new Schema({
  ...opportunityState,
  id: required, createdAt: Date, stageChangedAt: Date, resolvedAt: Date, messageOffset: Number,
  history: [new Schema({
    suggestion: new Schema({
      stage: { ...required, enum: PIPELINE_STAGES }, reason: required, confidence: required,
      automated: String, threshold: String,
      ruleVersion: required, settingsVersion: Number, threadVersion: Number, incomingCount: Number,
    }, embedded),
    reviewedId: String,
    operationId: required, fingerprint: String, action: required, actor: participant,
    at: Date, reason: String, before: snapshot, after: snapshot,
  }, embedded)],
}, embedded);

export const ConversationSchema = new Schema<Conversation>({
  automation: new Schema({ dueAt: Date, settingsVersion: Number, threadVersion: Number, opportunityId: required }, embedded),
  id: required, businessId: required, normalizedPhone: required,
  channel: { ...required, enum: CHANNELS },
  contact: new Schema({
    name: required, phone: required, lid: String, avatarColor: String, address: String, notes: String,
  }, embedded),
  status: required, attentionMode: required, assignedOperatorId: String, assignedOperatorName: String,
  needsAttention: Boolean, aiActive: Boolean, unreadCount: Number, starred: Boolean,
  lastActivityAt: Date, createdAt: Date, updatedAt: Date, version: Number,
  messages: [message], events: [event],
  opportunities: { type: [opportunity], default: undefined },
  opportunityOrderIds: { type: [String], default: undefined },
  pipelineOverride: new Schema({ stage: required, autoSnapshot: required }, embedded),
  crmStageOverride: String,
}, { collection: 'pedidos_conversations', versionKey: false, strict: 'throw' });

ConversationSchema.index({ 'automation.dueAt': 1 }, { sparse: true });
ConversationSchema.index({ businessId: 1, id: 1 }, { unique: true });
ConversationSchema.index({ businessId: 1, lastActivityAt: -1 });
ConversationSchema.index({ businessId: 1, normalizedPhone: 1, channel: 1 }, { unique: true });

// A multikey index excludes unlinked threads. The domain also checks duplicates within one document.
ConversationSchema.index({ businessId: 1, opportunityOrderIds: 1 }, {
  unique: true, partialFilterExpression: { 'opportunityOrderIds.0': { $exists: true } },
});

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
  automationRevision: Number,
  assistance: new Schema({
    version: { type: Number, required: true }, enabled: { type: Boolean, required: true },
    rules: { type: [new Schema({ stage: required, threshold: required, phrase: String }, embedded)], default: undefined },
  }, embedded),
  layout: new Schema({
    version: { type: Number, required: true },
    stages: [new Schema({ id: required, label: required, color: required }, embedded)],
  }, embedded),
  businessId: required, config: { type: config, required: true },
}, { collection: 'pedidos_conversation_configs', versionKey: false, strict: 'throw' });
ConversationConfigSchema.index({ businessId: 1 }, { unique: true });
