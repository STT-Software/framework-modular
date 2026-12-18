import type { Conversation } from "./conversationsDomain";
import type { Opportunity, PipelineStageId } from "./opportunityTypes";

export type AutomationRule = { stage: PipelineStageId; threshold: "suggest" | "high" | "medium"; phrase: string };
export type AssistanceSettings = { enabled: boolean; version: number; rules?: AutomationRule[] };

export const thresholdLabels = {
  suggest: "Solo sugerir",
  high: "Mover con confianza alta",
  medium: "Mover con confianza media o alta",
};

export function duplicateCriteria(rules: AutomationRule[]) {
  const phrases = rules.map(rule => rule.phrase.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/\s+/g, " ")).filter(Boolean);
  return new Set(phrases).size !== phrases.length;
}

export function currentSuggestion(thread: Conversation, sale: Opportunity, settings: AssistanceSettings) {
  if (!settings.enabled || sale.assistancePaused || sale.outcome !== "open") return;
  const suggestion = sale.history.at(-1)?.suggestion;
  if (suggestion?.automated && suggestion.automated !== "suggested") return;
  if (suggestion && suggestion.threadVersion === thread.version && suggestion.settingsVersion === settings.version) {
    return suggestion;
  }
}

export function waitForAnalysis(thread: Conversation, sale: Opportunity, now: number) {
  const incoming = thread.messages.slice(sale.messageOffset ?? 0)
    .filter(message => message.author === "customer" && !message.isInternalNote);
  const last = [...sale.history].reverse().find(event => event.suggestion);
  const needed = last?.suggestion ? last.suggestion.incomingCount + 3 : 5;
  const missing = needed - incoming.length;
  if (missing > 0) return missing === 1 ? "Falta un mensaje del cliente." : "Faltan " + missing + " mensajes del cliente.";
  const next = Math.max(Date.parse(incoming[incoming.length - 1].createdAt) + 60_000,
    last ? Date.parse(last.at) + 180_000 : 0);
  return next > now ? "Disponible en " + Math.ceil((next - now) / 1000) + " s." : "";
}

export function assistanceMetrics(threads: Conversation[]) {
  const stages = new Map<PipelineStageId, { moved: number; generated: number; accepted: number; corrected: number; dismissed: number }>();
  let seconds = 0;
  let decisions = 0;
  for (const thread of threads) {
    for (const sale of thread.opportunities ?? []) {
      const reviews = new Map(sale.history.filter(event => event.reviewedId).map(event => [event.reviewedId, event]));
      for (const event of sale.history) {
        if (!event.suggestion) continue;
        const { stage } = event.suggestion;
        const row = stages.get(stage) ?? { moved: 0, generated: 0, accepted: 0, corrected: 0, dismissed: 0 };
        stages.set(stage, row);
        row.generated++;
        if (event.suggestion.automated === "moved") row.moved++;
        const review = reviews.get(event.operationId);
        if (!review) continue;
        if (review.action === "acceptSuggestion") row.accepted++;
        else if (review.action === "correctSuggestion") row.corrected++;
        else if (review.action === "dismissSuggestion") row.dismissed++;
        else continue;
        seconds += Math.max(0, Date.parse(review.at) - Date.parse(event.at)) / 1000;
        decisions++;
      }
    }
  }
  return { stages, averageSeconds: decisions ? Math.round(seconds / decisions) : null };
}
