import type { Opportunity, PipelineStageId } from './opportunity-types';
export { PIPELINE_STAGES, type PipelineStageId } from './opportunity-types';

export const CHANNELS = ['whatsapp', 'messenger', 'instagram'] as const;
export type ConversationChannel = (typeof CHANNELS)[number];
export const CRM_STAGES = ['new', 'in_conversation', 'interested', 'customer', 'lost'] as const;
export type CrmStageId = (typeof CRM_STAGES)[number];
export const ORDER_EVENTS = [
  'advanced', 'confirmed', 'preparing', 'ready', 'in_transit', 'delivered', 'cancelled', 'paid', 'delivery_incident',
] as const;
export type OrderNotificationEventType = (typeof ORDER_EVENTS)[number];
export const ACTIONS = [
  'takeOver', 'assign', 'returnToBot', 'requestHuman', 'close', 'reopen', 'markRead', 'markUnread',
  'toggleStar', 'saveContactNotes', 'pipelineOverride', 'crmStageOverride',
] as const;

export interface ConversationAction {
  action: (typeof ACTIONS)[number];
  operatorId?: string;
  notes?: string;
  pipelineOverride?: PipelineOverrideEntry | null;
  crmStageOverride?: CrmStageId | null;
}

export interface InboundMessage {
  operationId?: string;
  channel: ConversationChannel;
  phone: string;
  name?: string;
  lid?: string;
  address?: string;
  text: string;
}

export type ConversationStatus = 'open' | 'waiting' | 'attended' | 'closed';

export type AttentionMode = 'bot' | 'human';

export type MessageAuthor = 'customer' | 'agent' | 'bot';

export type ConversationEventKind =
  | 'handoff_requested'
  | 'taken'
  | 'returned_to_bot'
  | 'closed'
  | 'reopened'
  | 'order_linked';

export interface MessageTraceability {
  flow: string;
  moduleTag: string;
  suggestedAction: string;
  confidence: number;
  orderId?: string;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  author: MessageAuthor;
  authorName?: string;
  text: string;
  createdAt: Date;
  isInternalNote?: boolean;
  wamid?: string;
  orderEventKey?: string;
  read?: boolean;
  orderId?: string;
  traceability?: MessageTraceability;
}

export interface ConversationEvent {
  id: string;
  conversationId: string;
  kind: ConversationEventKind;
  text: string;
  createdAt: Date;
}

export interface ConversationContact {
  name: string;
  phone: string;
  lid?: string;
  avatarColor: string;
  address?: string;
  notes?: string;
}

export interface Conversation {
  automation?: { dueAt: Date; opportunityId: string; settingsVersion: number; threadVersion: number };
  opportunities?: Opportunity[];
  opportunityOrderIds?: string[];
  businessId: string;
  normalizedPhone: string;
  version: number;
  updatedAt: Date;
  pipelineOverride: PipelineOverrideEntry | null;
  crmStageOverride: CrmStageId | null;
  id: string;
  channel: ConversationChannel;
  contact: ConversationContact;
  status: ConversationStatus;
  attentionMode: AttentionMode;
  assignedOperatorId: string | null;
  assignedOperatorName: string | null;
  needsAttention: boolean;
  aiActive: boolean;
  unreadCount: number;
  starred: boolean;
  lastActivityAt: Date;
  createdAt: Date;
  messages: ConversationMessage[];
  events: ConversationEvent[];
}

export interface QuickTemplate {
  id: string;
  key: 'menu' | 'location' | 'payment' | 'tracking';
  label: string;
  text: string;
}

export interface ChannelFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface ChannelConfigState {
  modelName: string;
  temperature: number;
  maxTokens: number;
  assistantName: string;
  personality: 'friendly' | 'professional' | 'concise';
  treatment: 'tu' | 'usted';
  responseStyle: 'guided' | 'direct';
  useEmojis: boolean;
  autoEscalateClaims: boolean;
  instructions: string;
  welcomeMessage: string;
  handoffRules: string;
  guardrails: string;
  faqs: ChannelFaqItem[];
  autoQuoteServices: boolean;
  servicesNote: string;
  businessHoursEnabled: boolean;
  openTime: string;
  closeTime: string;
  workDays: string[];
  outOfHoursMessage: string;
  masterAutoReply: boolean;
  whatsappConnected: boolean;
  whatsappNumber: string;
  knowledgeNotes: string;
  templates: QuickTemplate[];
}

export interface PipelineOverrideEntry {
  stage: PipelineStageId;
  autoSnapshot: PipelineStageId;
}

export interface BotReplyResult {
  text: string;
  traceability: MessageTraceability;
  requestHuman?: boolean;
}

