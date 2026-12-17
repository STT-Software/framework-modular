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
  suggestedStage?: PipelineStageId;
  owner: Owner | null;
  nextAction: { text: string; dueAt: string } | null;
  orderId?: string;
}

export type OpportunityChange =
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
  actor: Owner;
  before: OpportunityState | null;
  after: OpportunityState;
  reason?: string;
}

export interface Opportunity extends OpportunityState {
  id: string;
  createdAt: string;
  stageChangedAt: string;
  resolvedAt?: string;
  history: OpportunityEvent[];
}
