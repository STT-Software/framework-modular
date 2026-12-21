import { roundMoney, toCents } from "./money";
import type { PipelineStageId, Opportunity, Owner } from "./opportunityTypes";
import type { Conversation, ConversationChannel } from "./conversationsDomain";
import type { Order } from "./order";

export type StageStyle = { id: PipelineStageId; label: string; color: string };
export type PipelineLayout = { version: number; stages: StageStyle[] };
export type PipelineFilters = {
  owner: string;
  channel: string;
  stages: PipelineStageId[];
  task: string;
  openedFrom: string;
  openedTo: string;
  from: string;
  to: string;
};

export const emptyFilters: PipelineFilters = {
  owner: "", channel: "", stages: [], task: "", openedFrom: "", openedTo: "", from: "", to: "",
};

export function filterOwners(owners: Owner[], threads: Conversation[]) {
  const known = new Map(owners.map(owner => [owner.id, owner.name]));
  for (const thread of threads) {
    for (const sale of thread.opportunities ?? []) {
      if (sale.owner && !known.has(sale.owner.id)) known.set(sale.owner.id, sale.owner.name);
    }
  }
  return [...known].map(([id, name]) => ({ id, name }));
}

export function pipelineFilter(filters: PipelineFilters, timezone: string, now: number) {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone });
  const between = (value: string | undefined, from: string, to: string) => {
    if (!from && !to) return true;
    if (!value) return false;
    const day = date.format(new Date(value));
    return (!from || day >= from) && (!to || day <= to);
  };
  return (channel: ConversationChannel, stage: PipelineStageId, sale?: Opportunity) => {
    if (filters.channel && filters.channel !== channel) return false;
    if (filters.stages.length && !filters.stages.includes(stage)) return false;
    if (filters.owner && (sale?.owner?.id ?? "unassigned") !== filters.owner) return false;
    if (sale && sale.outcome !== "open") return between(sale.resolvedAt, filters.from, filters.to);
    if (!between(sale?.createdAt, filters.openedFrom, filters.openedTo)) return false;
    const task = sale?.nextAction;
    const status = !task ? "none" : Date.parse(task.dueAt) < now ? "overdue" : "planned";
    return !filters.task || status === filters.task;
  };
}

type LinkedOrder = Pick<Order, "id" | "total" | "stage">;
export function openValue(sale: Opportunity, order?: LinkedOrder) {
  return order && order.id === sale.orderId && order.stage !== "cancelled" ? roundMoney(order.total) : sale.estimate;
}

export function pipelineMetrics(rows: { sale: Opportunity; order?: LinkedOrder }[], now: number) {
  const seen = new Set<string>();
  const orders = new Set<string>();
  const stageTotals: Partial<Record<PipelineStageId, number>> = {};
  let open = 0, totalCents = 0, unknown = 0, overdue = 0, won = 0, lost = 0;
  for (const { sale, order } of rows) {
    if (seen.has(sale.id)) continue;
    seen.add(sale.id);
    if (sale.outcome === "won") { won++; continue; }
    if (sale.outcome === "lost") { lost++; continue; }
    open++;
    if (sale.nextAction && Date.parse(sale.nextAction.dueAt) < now) overdue++;
    const value = openValue(sale, order);
    if (value === undefined) { unknown++; continue; }
    if (order && order.id === sale.orderId && order.stage !== "cancelled") {
      if (orders.has(order.id)) continue;
      orders.add(order.id);
    }
    const cents = toCents(value);
    totalCents += cents;
    stageTotals[sale.stage] = (stageTotals[sale.stage] ?? 0) + cents;
  }
  const rate = won + lost ? Math.round(won * 1000 / (won + lost)) / 10 : null;
  for (const stage of Object.keys(stageTotals) as PipelineStageId[]) {
    stageTotals[stage] = stageTotals[stage]! / 100;
  }
  return { open, total: totalCents / 100, stageTotals, unknown, overdue, won, lost, rate };
}

export type PipelineAppointment = {
  id: string;
  opportunityId: string;
  date: string;
  time: string;
  professional: string;
  status: "pending" | "confirmed";
  withinWeek: boolean;
  linked: boolean;
};

export function appointmentCount(appointments: PipelineAppointment[] | null | undefined, visible: Set<string>) {
  if (!appointments) return appointments;
  const ids = new Set(appointments
    .filter(item => item.linked && item.withinWeek && visible.has(item.opportunityId))
    .map(item => item.id));
  return ids.size;
}

export function appointmentTime({ date, time }: PipelineAppointment) {
  const [year, month, day] = date.split("-");
  return day + "/" + month + "/" + year + " · " + time;
}
