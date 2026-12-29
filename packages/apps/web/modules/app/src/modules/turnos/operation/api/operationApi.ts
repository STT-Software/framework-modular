import { call, root } from "../../api/turnosApi";
import type { OperatorViewId, QueueMode } from "../../types";
import { BOARD_COMPLETED_LIMIT } from "../types";
import type {
  ActivityItem,
  BoardEntry,
  Outcome,
  Overview,
  QueueSummary,
  Role,
  RoomScreen,
  Statistics,
  SurveyResponsePage,
  SurveySummary,
  TeamMember,
  Ticket,
  TicketPage,
  TrackingView,
  Workday,
  WorkdayStatus,
} from "../types";
/**
 * Cliente HTTP de la operación de Turnos. El operador usa `/operation/*` y el administrador `/insights/*`: las rutas de turnos, filas y
 * encuestas son las mismas en los dos lados, y lo que cada uno puede ver o hacer lo decide el servidor en cada petición.
 */
const side = (role: Role, businessId: string) => `${root(businessId)}/${role === "admin" ? "insights" : "operation"}`;
const trackingPath = (role: Role, businessId: string, ticketId: string) =>
  `${side(role, businessId)}/tickets/${encodeURIComponent(ticketId)}/tracking`;
const query = (params: Record<string, string | number | boolean | undefined | null | string[]>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    search.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};
export interface TicketQuery {
  queueId?: string;
  status?: string[];
  search?: string;
  mine?: boolean;
  range?: string;
  from?: string;
  to?: string;
  order?: "newest" | "arrival";
  page?: number;
  pageSize?: number;
}
export interface CreateTicketBody {
  customerName: string;
  customerPhone?: string;
  whatsappConsent: boolean;
  customerEmail?: string;
  note?: string;
  answers?: Record<string, unknown>;
  clientRequestId: string;
}
export function roomQuery(queueId: string | undefined, view?: "preview" | "display") {
  const params = new URLSearchParams();
  if (view) params.set("view", view);
  if (queueId !== undefined) params.set("queueId", queueId);
  return params.size ? `?${params}` : "";
}

export type AutomaticAction = "start" | "stop" | "pause" | "resume" | "now" | "recall" | "arrived";
export interface AutomaticSession {
  queueId: string;
  state: "active" | "waiting" | "paused" | "stopped";
  nextAt: string | null;
  ticketId: string | null;
  arrived: boolean;
}
export interface AutomaticStatus { sessions: AutomaticSession[]; serverTime: string }

export const operationApi = {
  workday: (token: string, id: string) => call<Workday>(side("admin", id) + "/workday", token),
  workdayStatus: (token: string, role: Role, id: string) => call<WorkdayStatus>(side(role, id) + "/workday/status", token),
  changeWorkday: (token: string, id: string, json: { action: "close" | "reopen"; review: string; cancelWaiting: boolean }) =>
    call<WorkdayStatus>(side("admin", id) + "/workday", token, { method: "POST", json }),
  statistics: (token: string, businessId: string, params: Pick<TicketQuery, "range" | "from" | "to" | "queueId">) =>
    call<Statistics>(`${side("admin", businessId)}/statistics${query({ ...params })}`, token),
  tracking: (token: string, role: Role, businessId: string, ticketId: string) =>
    call<TrackingView>(trackingPath(role, businessId, ticketId), token),
  simulateTracking: (token: string, role: Role, businessId: string, ticketId: string) =>
    call<{ simulated: true; recorded: boolean }>(trackingPath(role, businessId, ticketId) + "/simulate", token, { method: "POST" }),
  trackingLink: (token: string, role: Role, businessId: string, ticketId: string) =>
    call<{ token: string; expiresAt: string }>(trackingPath(role, businessId, ticketId) + "/link", token, { method: "POST" }),
  automatic: (token: string, role: Role, businessId: string) =>
    call<AutomaticStatus>(`${side(role, businessId)}/automatic`, token),
  control: (token: string, role: Role, businessId: string, queueId: string, action: AutomaticAction, ticketId?: string) =>
    call<AutomaticStatus>(`${side(role, businessId)}/queues/${encodeURIComponent(queueId)}/automatic`, token, {
      method: "POST", json: { action, ticketId },
    }),
  /** «Inicio»: el operador pide su resumen; el administrador, el tablero del negocio. */
  overview: (token: string, role: Role, businessId: string, range = "today") =>
    call<Overview>(role === "admin" ? `${side(role, businessId)}/overview${query({ range })}` : `${side(role, businessId)}/home${query({ range })}`, token),
  board: async (token: string, role: Role, businessId: string) => (await call<{ queues: BoardEntry[] }>(`${side(role, businessId)}/queues`, token)).queues,
  tickets: (token: string, role: Role, businessId: string, params: TicketQuery) => call<TicketPage>(`${side(role, businessId)}/tickets${query({ ...params })}`, token),
  ticket: async (token: string, role: Role, businessId: string, ticketId: string) =>
    (await call<{ ticket: Ticket }>(`${side(role, businessId)}/tickets/${encodeURIComponent(ticketId)}`, token)).ticket,
  current: async (token: string, role: Role, businessId: string, queueId: string) =>
    (await call<{ ticket: Ticket | null }>(`${side(role, businessId)}/tickets/current${query({ queueId })}`, token)).ticket,
  create: (token: string, role: Role, businessId: string, queueId: string, body: CreateTicketBody) =>
    call<{ created: boolean; ticket: Ticket }>(`${side(role, businessId)}/queues/${encodeURIComponent(queueId)}/tickets`, token, { method: "POST", json: body }),
  callNext: (token: string, role: Role, businessId: string, queueId: string) =>
    call<Outcome>(`${side(role, businessId)}/queues/${encodeURIComponent(queueId)}/call-next`, token, { method: "POST" }),
  move: (token: string, role: Role, businessId: string, ticketId: string, beforeTicketId: string | null) =>
    call<{ moved: boolean }>(`${side(role, businessId)}/tickets/${encodeURIComponent(ticketId)}/move`, token, {
      method: "POST", json: { beforeTicketId },
    }),
  act: (token: string, role: Role, businessId: string, ticketId: string, action: "call" | "complete" | "cancel" | "no-show", reason?: string) =>
    call<Outcome>(`${side(role, businessId)}/tickets/${encodeURIComponent(ticketId)}/${action}`, token, {
      method: "POST",
      ...(action === "cancel" && reason ? { json: { reason } } : {}),
    }),
  setQueueStatus: async (token: string, role: Role, businessId: string, queueId: string, status: "paused" | "active") =>
    (await call<{ queue: QueueSummary }>(`${side(role, businessId)}/queues/${encodeURIComponent(queueId)}/${status === "paused" ? "pause" : "resume"}`, token, { method: "POST" })).queue,
  activity: async (token: string, role: Role, businessId: string, limit = 10) =>
    (await call<{ items: ActivityItem[] }>(`${side(role, businessId)}/activity${query({ limit })}`, token)).items,
  surveySummary: (token: string, role: Role, businessId: string, params: { range?: string; queueId?: string }) =>
    call<SurveySummary>(`${side(role, businessId)}/surveys/summary${query(params)}`, token),
  surveyResponses: (token: string, role: Role, businessId: string, params: { range?: string; queueId?: string; rating?: number; page?: number; pageSize?: number }) =>
    call<SurveyResponsePage>(`${side(role, businessId)}/surveys/responses${query(params)}`, token),
  /** Solo el administrador. */
  team: async (token: string, businessId: string, range = "today") => (await call<{ members: TeamMember[] }>(`${side("admin", businessId)}/team${query({ range })}`, token)).members,
  roomScreen: (token: string, businessId: string, queueId?: string) =>
    call<RoomScreen>(`${side("admin", businessId)}/room-screen${roomQuery(queueId, "preview")}`, token),
  roomDisplay: (token: string, businessId: string, queueId?: string) =>
    call<RoomScreen>(`${side("admin", businessId)}/room-screen${roomQuery(queueId, "display")}`, token),
  saveRoomScreen: (token: string, businessId: string, body: RoomScreen["settings"]) =>
    call<RoomScreen>(`${side("admin", businessId)}/room-screen`, token, { method: "PUT", json: body }),
  saveSurvey: (token: string, businessId: string, body: unknown) => call<unknown>(`${side("admin", businessId)}/surveys/config`, token, { method: "PUT", json: body }),
  /** El reporte CSV con los mismos filtros de la lista. */
  report: async (token: string, businessId: string, params: TicketQuery) => {
    const response = await fetch(`${(import.meta.env.VITE_TURNOS_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/turnos"}${side("admin", businessId)}/tickets.csv${query({ ...params })}`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`report ${response.status}`);
    return { blob: await response.blob(), truncated: response.headers.get("X-Report-Truncated") === "true" };
  },
};
export type { OperatorViewId };

// In a manual queue, dropping below the last card means "end of the line", not "end of page".
export async function loadBoardTickets(token: string, role: Role, businessId: string, queueId?: string, mode?: QueueMode) {
  if (!queueId || !mode) return [];
  const pageSize = 100;
  const read = (page: number) => operationApi.tickets(token, role, businessId, {
    queueId, page, pageSize, order: "arrival", status: ["waiting", "attending"],
  });
  const first = await read(1);
  if (mode === "auto" || first.total <= pageSize) return first.items;
  const tickets = new Map(first.items.map(ticket => [ticket.id, ticket]));
  for (let page = 2; page <= Math.ceil(first.total / pageSize); page++) {
    const { items } = await read(page);
    for (const ticket of items) tickets.set(ticket.id, ticket);
    if (items.length < pageSize) break;
  }
  return [...tickets.values()];
}

// Publish all columns together so a completed ticket never vanishes between two HTTP responses.
export async function loadQueueBoard(token: string, role: Role, businessId: string, queueId: string, mode: QueueMode) {
  const [open, done, current, automatic] = await Promise.all([
    loadBoardTickets(token, role, businessId, queueId, mode),
    operationApi.tickets(token, role, businessId, { queueId, status: ["completed"], range: "today", pageSize: BOARD_COMPLETED_LIMIT }),
    operationApi.current(token, role, businessId, queueId),
    mode === "auto" ? operationApi.automatic(token, role, businessId) : null,
  ]);
  // A completion can race the open-tickets query. Give the terminal state precedence.
  const completed = new Set(done.items.map(ticket => ticket.id));
  const active = open.filter(ticket => !completed.has(ticket.id));
  return {
    mode,
    waiting: active.filter(ticket => ticket.status === "waiting"),
    attending: active.filter(ticket => ticket.status === "attending"),
    completed: done.items,
    current: current && !completed.has(current.id) ? current : null,
    automatic,
  };
}

/** La dirección del canal en vivo (Server-Sent Events) de cada lado. */
export const eventsUrl = (role: Role, businessId: string): string =>
  `${(import.meta.env.VITE_TURNOS_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/turnos"}${side(role, businessId)}/events`;
