export type PipelineStageId =
  | "initial_contact"
  | "offer_sent"
  | "follow_up"
  | "closing"
  | "payment_validation";

export type Owner = { id: string; name: string };
export interface OpportunityState {
  outcome: "open" | "won" | "lost";
  stage: PipelineStageId;
  estimate?: number;
  manual: boolean;
  assistancePaused?: boolean;
  suggestedStage?: PipelineStageId;
  owner: Owner | null;
  nextAction: { text: string; dueAt: string } | null;
  orderId?: string;
}

export interface StageSuggestion {
  stage: PipelineStageId;
  confidence: "high" | "medium" | "low";
  reason: string;
  ruleVersion: string;
  incomingCount: number;
  settingsVersion: number;
  threadVersion: number;
  automated?: "suggested" | "moved" | "unchanged";
  threshold?: "suggest" | "high" | "medium";
}

export type OpportunityChange =
  | { action: "analyze" | "acceptSuggestion" | "dismissSuggestion" | "pauseAssistance" | "resumeAssistance"; assistanceVersion: number }
  | { action: "correctSuggestion"; stage: PipelineStageId; assistanceVersion: number }
  | { action: "open"; stage?: PipelineStageId }
  | { action: "estimate"; estimate: number | null }
  | { action: "move"; stage: PipelineStageId }
  | { action: "plan"; ownerId: string; task?: string; dueAt?: string }
  | { action: "complete" | "automatic" | "won" }
  | { action: "link"; orderId: string }
  | { action: "lost" | "correct"; reason: string };

export type OpportunityCommand = OpportunityChange & {
  operationId: string;
  expectedVersion: number;
  opportunityId?: string;
};

export interface OpportunityEvent {
  operationId: string;
  action: OpportunityChange["action"] | "assignment" | "signal";
  at: string;
  suggestion?: StageSuggestion;
  reviewedId?: string;
  actor: Owner;
  before: OpportunityState | null;
  after: OpportunityState;
  reason?: string;
}

export interface Opportunity extends OpportunityState {
  id: string;
  createdAt: string;
  stageChangedAt: string;
  messageOffset?: number;
  resolvedAt?: string;
  history: OpportunityEvent[];
}
