import type { OrderOperatorStage } from "../../types";
import { carrierLabel } from "./carrierDirectory";
import type { Order } from "./order";

export const listGroups = ["to_prepare", "preparing", "in_transit", "scheduled", "closed"] as const;
export type ListGroupId = typeof listGroups[number];
const subFilters = ["all", "new", "confirmed", "preparing", "ready", "delivered", "cancelled"] as const;
export type SubFilterId = typeof subFilters[number];

export function stageToListGroup(stage: string): ListGroupId {
  if (stage === "scheduled") return "scheduled";
  if (stage === "delivered" || stage === "cancelled") return "closed";
  if (stage === "in_transit") return "in_transit";
  if (stage === "new" || stage === "confirmed") return "to_prepare";
  return "preparing";
}

export function orderStage(order: Order) {
  return order.scheduledFor && order.stage !== "delivered" && order.stage !== "cancelled"
    ? "scheduled" : order.stage;
}

export function readListFilters(params: URLSearchParams) {
  const stages = params.get("estado")?.split(",").filter(Boolean) ?? [];
  const group = listGroups.find(item => item === params.get("grupo")) ??
    stageToListGroup(stages[0] ?? "new");
  const subFilter = subFilters.find(item => item === params.get("etapa") &&
    stageToListGroup(item) === group && (!stages.length || stages.includes(item))) ?? "all";
  return { stages, group, subFilter };
}

export const orderTasks = [
  { stage: "new", label: "Por confirmar", role: "confirmation" },
  { stage: "confirmed", label: "Por preparar", role: "preparation" },
  { stage: "preparing", label: "En preparación", role: "preparation" },
  { stage: "ready", label: "Listos para despacho", role: "dispatch" },
  { stage: "in_transit", label: "En camino", role: "dispatch" },
] as const;

export function assignedTasks(isAdmin: boolean, stages: readonly OrderOperatorStage[]) {
  return orderTasks.filter(task => isAdmin || stages.includes(task.role));
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function orderMatcher(query: string) {
  const text = normalize(query);
  const compact = text.replace(/[\s-]/g, "");
  const digits = /^[+\d()\s-]+$/.test(text) ? text.replace(/\D/g, "") : "";
  return (order: Order) => !text ||
    (Boolean(compact) && normalize(order.code).replace(/[\s-]/g, "").includes(compact)) ||
    (Boolean(digits) && order.customerPhone.replace(/\D/g, "").includes(digits)) ||
    [
      order.customerName,
      order.trackingNumber,
      order.carrier,
      order.carrier ? carrierLabel(order.carrier) : undefined,
      order.courierName,
      order.customerPhone,
    ]
      .some(value => value && normalize(value).includes(text)) ||
    order.items.some(item => normalize(item.name).includes(text));
}
