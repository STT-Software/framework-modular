export const PIPELINE_STAGES = ['initial_contact', 'offer_sent', 'follow_up', 'closing', 'payment_validation'] as const;
export type PipelineStageId = (typeof PIPELINE_STAGES)[number];

interface Participant { id: string; name: string }

export const ASSISTANCE_ACTIONS = [
  'analyze', 'acceptSuggestion', 'dismissSuggestion', 'correctSuggestion', 'pauseAssistance', 'resumeAssistance',
] as const;

export interface AutomationRule {
  stage: PipelineStageId;
  threshold: 'suggest' | 'high' | 'medium';
  phrase: string;
}

export interface AssistanceSettings {
  enabled: boolean;
  version: number;
  rules?: AutomationRule[];
}

export interface StageSuggestion {
  stage: PipelineStageId;
  reason: string;
  confidence: 'high' | 'medium' | 'low';
  ruleVersion: string;
  settingsVersion: number;
  automated?: 'suggested' | 'moved' | 'unchanged';
  threshold?: AutomationRule['threshold'];
  threadVersion: number;
  incomingCount: number;
}

export const OPPORTUNITY_ACTIONS = [
  ...ASSISTANCE_ACTIONS,
  'open', 'estimate', 'move', 'automatic', 'plan', 'complete', 'link', 'won', 'lost', 'correct',
] as const;

export interface OpportunityCommand {
  action: (typeof OPPORTUNITY_ACTIONS)[number];
  operationId: string;
  assistanceVersion?: number;
  expectedVersion: number;
  opportunityId?: string;
  estimate?: number | null;
  stage?: PipelineStageId;
  ownerId?: string;
  task?: string;
  dueAt?: string;
  orderId?: string;
  reason?: string;
}

export interface OpportunityState {
  stage: PipelineStageId;
  estimate?: number;
  manual: boolean;
  assistancePaused?: boolean;
  suggestedStage?: PipelineStageId;
  owner: Participant | null;
  nextAction: { text: string; dueAt: Date } | null;
  orderId?: string;
  outcome: 'open' | 'won' | 'lost';
}

export interface OpportunityEvent {
  operationId: string;
  fingerprint?: string;
  suggestion?: StageSuggestion;
  reviewedId?: string;
  action: OpportunityCommand['action'] | 'signal' | 'assignment';
  actor: Participant;
  at: Date;
  reason?: string;
  before: OpportunityState | null;
  after: OpportunityState;
}

export interface Opportunity extends OpportunityState {
  id: string;
  createdAt: Date;
  stageChangedAt: Date;
  resolvedAt?: Date;
  messageOffset: number;
  history: OpportunityEvent[];
}
