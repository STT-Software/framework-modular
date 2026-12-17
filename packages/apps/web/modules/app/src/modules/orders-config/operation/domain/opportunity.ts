import { PIPELINE_STAGES, type Conversation, type PipelineStageId } from "./conversationsDomain";

export type { Owner, OpportunityState, OpportunityChange, OpportunityCommand, OpportunityEvent, Opportunity } from "./opportunityTypes";

export function activeSale(thread: Conversation) {
  return thread.opportunities?.find(sale => sale.outcome === "open");
}

export function stageLabel(stage: PipelineStageId, stages = PIPELINE_STAGES) {
  return stages.find(item => item.id === stage)?.label;
}

export function localTime(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const part = (key: string) => parts.find(p => p.type === key)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

// Convert wall time in the business zone. Reject nonexistent times during a daylight-saving gap.
export function toInstant(local: string, zone: string) {
  const wall = Date.parse(local + ":00Z");
  if (!Number.isFinite(wall)) return null;
  let instant = wall;
  for (let i = 0; i < 3; i++) {
    const rendered = localTime(new Date(instant).toISOString(), zone);
    if (rendered === local) return new Date(instant).toISOString();
    instant += wall - Date.parse(rendered + ":00Z");
  }
  return null;
}

export function displayTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("es-CO", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
