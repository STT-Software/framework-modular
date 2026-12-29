import type { OperatorViewId, QueueColor, QueueMode, RoomScreenSettings } from "../types";
/** Lo que devuelve el servicio de Turnos para la operación (contrato en el README de packages/services/necto-api, «Operación de Turnos»). */
export type Role = "admin" | "operator";
export type TicketStatus = "waiting" | "attending" | "completed" | "cancelled" | "no-show";
export type TicketEventType = "created" | "called" | "recalled" | "completed" | "cancelled" | "no-show" | "released";
export const TICKET_STATUSES: readonly TicketStatus[] = ["waiting", "attending", "completed", "cancelled", "no-show"];
export const BOARD_COMPLETED_LIMIT = 40;
export interface Ticket {
  id: string;
  code: string;
  queue: { id: string; name: string };
  status: TicketStatus;
  customer: { name: string | null; phone: string | null; email: string | null };
  answers: Array<{ fieldId: string; label: string; type: string; value: string | number | boolean }>;
  note: string | null;
  createdAt: string;
  createdBy: { id: string; name: string };
  calledAt: string | null;
  lastCalledAt: string | null;
  recallCount: number;
  attendedBy: { id: string; name: string } | null;
  finishedAt: string | null;
  cancelReason: string | null;
  waitMinutes: number | null;
  serviceMinutes: number | null;
  /** Solo al abrir un turno. */
  events?: Array<{ type: TicketEventType; at: string; by: { id: string; name: string }; automatic: boolean }>;
}
export interface TicketPage {
  items: Ticket[];
  total: number;
  page: number;
  pageSize: number;
}
export interface TrackingSnapshot {
  code: string;
  queue: string;
  status: TicketStatus;
  serving: string[];
  ahead: number | null;
  estimatedMinutes: number | null;
}
export interface TrackingNotice {
  kind: "created" | "called";
  mode?: "service" | "template";
  at: string;
  attempts?: number;
  nextAttemptAt?: string;
  status: "queued" | "sending" | "uncertain" | "accepted" | "sent" | "delivered" | "read" | "failed" | "rejected";
  reason?: string;
}
export interface TrackingView {
  snapshot: TrackingSnapshot;
  preview: string;
  simulated: boolean;
  whatsappConsent: boolean;
  notices: TrackingNotice[];
  messages: Array<{
    kind: "created" | "approaching" | "next" | "called" | "recalled" | "update";
    text: string;
    at: string;
  }>;
}
export interface Outcome {
  applied: boolean;
  ticket: Ticket;
  next: Ticket | null;
}
export type QueueState = "paused" | "empty" | "normal" | "busy" | "full";
export interface QueueSummary {
  id: string;
  name: string;
  color: QueueColor;
  mode: QueueMode;
  status: "active" | "paused";
  averageMinutes: number;
}
export interface BoardEntry {
  queue: QueueSummary;
  waiting: number;
  attending: number;
  longestWaitMinutes: number | null;
  urgent: number;
  state: QueueState;
}
export interface Totals {
  created: number;
  completed: number;
  cancelled: number;
  noShow: number;
  called: number;
  averageWaitMinutes: number | null;
  averageServiceMinutes: number | null;
  completionRate: number | null;
  noShowRate: number | null;
}
export interface Overview {
  range: { from: string; to: string; days: number };
  totals: Totals;
  mine: Totals | null;
  queues: Array<BoardEntry & { metrics: Omit<Totals, never> }>;
  daily: Array<{ day: string; created: number; completed: number; cancelled: number; noShow: number }>;
  hourly: Array<{ hour: number; created: number }>;
  truncated: boolean;
  generatedAt: string;
  /** Solo en el «Inicio» del operador. */
  current?: Ticket | null;
  currentCount?: number;
  activity?: ActivityItem[];
}
export interface ActivityItem {
  type: TicketEventType;
  at: string;
  by: { id: string; name: string };
  automatic: boolean;
  ticket: { id: string; code: string };
  queue: { id: string; name: string };
}
export interface StatisticsPeriod extends Pick<Overview, "range" | "daily" | "hourly" | "truncated"> {
  totals: Totals & { waiting: number; attending: number };
}
export interface Statistics {
  timezone: string;
  generatedAt: string;
  current: StatisticsPeriod;
  previous: StatisticsPeriod;
  queues: Array<Totals & { name: string }>;
  operators: Array<Totals & { name: string }>;
}
export interface TeamMember {
  operatorId: string;
  name: string;
  status: "pending" | "active" | "inactive";
  queueIds: string[];
  attended: number;
  completed: number;
  noShow: number;
  cancelled: number;
  averageServiceMinutes: number | null;
  currentCount: number;
  current: { ticketId: string; code: string; since: string } | null;
}
export interface Satisfaction {
  invited: number;
  responses: number;
  responseRate: number | null;
  average: number | null;
  satisfied: number | null;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}
export interface SurveySummary {
  range: { from: string; to: string };
  truncated: boolean;
  overall: Satisfaction;
  trend: Array<{ day: string; responses: number; average: number | null }>;
  byQueue: Array<{ queueId: string; queueName: string } & Satisfaction>;
  byOperator: Array<{ operatorId: string; operatorName: string } & Satisfaction>;
}
export interface SurveyResponseItem {
  id: string;
  ticketCode: string;
  queue: { id: string; name: string };
  operator: { id: string; name: string | null } | null;
  rating: number;
  comment: string | null;
  answeredAt: string;
  delivery?: { email: { status: string }; whatsapp: { status: string } };
}
export interface SurveyResponsePage {
  total: number;
  page: number;
  pageSize: number;
  items: SurveyResponseItem[];
}
export interface RoomTicket {
  ticketId: string;
  code: string;
  queueId: string;
  queueName: string;
}
export interface RoomCall extends RoomTicket {
  customer: string | null;
  /** Hora del anuncio más reciente en sala, incluidos los rellamados. */
  calledAt: string;
  recallCount: number;
  status: TicketStatus;
}
export interface RoomScreen {
  business: { name: string; timezone: string };
  settings: RoomScreenSettings;
  available: boolean;
  queue: { id: string; name: string } | null;
  current: RoomCall | null;
  calls: RoomCall[];
  upcoming: RoomTicket[];
}
/** Lo que la persona puede ver y hacer: lo dice el servidor y se renueva al instante si el administrador lo cambia. */
export interface Scope {
  role: Role;
  views: OperatorViewId[];
  /** Operador: la primera vista que tiene. */
  firstView: OperatorViewId | null;
}
/** Las secciones de Turnos (la parte de la dirección tras `/turnos/`). */
export type Section = "dashboard" | "tickets" | "create" | "queues" | "board" | "created" | "surveys" | "statistics" | "workday" | "team" | "display";
export const SECTION_VIEW: Record<string, OperatorViewId | "admin"> = {
  dashboard: "home",
  tickets: "my-turns",
  create: "create-turn",
  created: "create-turn",
  queues: "queues",
  board: "queues",
  surveys: "surveys",
  statistics: "admin",
  workday: "admin",
  team: "admin",
  display: "admin",
};
export const VIEW_SECTION: Record<OperatorViewId, Section> = {
  home: "dashboard",
  "my-turns": "tickets",
  "create-turn": "create",
  queues: "queues",
  surveys: "surveys",
};
export const VIEW_LABEL: Record<OperatorViewId, { label: string; description: string }> = {
  home: { label: "Inicio", description: "Resumen de la atención" },
  "my-turns": { label: "Mis turnos", description: "Consultar los turnos de sus filas" },
  "create-turn": { label: "Crear turno", description: "Registrar clientes en sus filas" },
  queues: { label: "Filas", description: "Ver y atender sus filas asignadas" },
  surveys: { label: "Encuestas", description: "Ver encuestas de sus filas" },
};

export interface WorkdayQueue {
  queueId: string;
  name: string;
  created: number;
  waiting: number;
  attending: number;
  completed: number;
  cancelled: number;
  noShow: number;
  carried: number;
}
export interface Workday {
  day: string;
  timezone: string;
  closed: boolean;
  review: string;
  queues: WorkdayQueue[];
  history: Array<{
    id: string; day: string; timezone: string; at: string; by: string;
    cancelledWaiting: number; carried: number; queues: WorkdayQueue[];
    reopenedAt: string | null; reopenedBy: string | null;
  }>;
}
export interface WorkdayStatus { closed: boolean; nextDayAt: string; serverTime: string; day: string }
