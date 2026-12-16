import type { Operator, Professional, Rules } from "../configuration";

export const STATUS_LABELS = {
  pending: "Por confirmar",
  confirmed: "Confirmada",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
} as const;

export type Status = keyof typeof STATUS_LABELS;
export type Role = "admin" | "operator";
export type View = "home" | "agenda" | "calendar" | "create" | "analytics" | "availability" | "team";

export interface BookingTime {
  date: string;
  time: string;
  durationMinutes: Rules["durationMinutes"];
}
export interface Booking extends BookingTime {
  professionalId: string;
  clientName: string;
  clientPhone: string;
  service: string;
  modality: Exclude<Rules["modality"], "both">;
  notes?: string;
}
export interface Appointment extends Booking {
  id: string;
  status: Status;
  revision: number;
}
export interface Workspace {
  name: string;
  email: string;
  businessName: string;
  timezone: string;
  now: Pick<BookingTime, "date" | "time">;
  views: View[];
  professionals: Professional[];
  defaults: Pick<Booking, "durationMinutes" | "modality">;
}
export interface Insights {
  total: number;
  clients: number;
  returning: number;
  virtual: number;
  inPerson: number;
  statuses: Array<{ status: Status; count: number }>;
  trend: Array<{ date: string; count: number }>;
  occupancy: Array<{ id: string; name: string; bookedMinutes: number; capacity: number; percentage: number | null }>;
}
export interface Home {
  today: string;
  appointmentsToday: number;
  pending: number;
  virtual: number;
  noShowRate: number | null;
  todayRows: Appointment[];
  upcoming: Appointment[];
  stats: Insights | null;
  team: Array<{ id: string; name: string; count: number }>;
}
export interface Detail {
  appointment: Appointment;
  allowedStatuses: Status[];
  canReschedule: boolean;
}
export interface DateFilter {
  from: string;
  to: string;
  professionalId?: string;
}
export interface Availability {
  revision: number;
  professionals: Professional[];
}
export interface AgendaApi {
  workspace: () => Promise<Workspace>;
  home: () => Promise<Home>;
  list: (view: "agenda" | "calendar", filter: DateFilter) => Promise<Appointment[]>;
  insights: (filter: DateFilter) => Promise<Insights>;
  availability: () => Promise<Availability>;
  updateAvailability: (professionalId: string, revision: number, hours: Pick<Professional, "slotMinutes" | "availability">) => Promise<{ revision: number; professional: Professional }>;
  team: () => Promise<Operator[]>;
  slots: (professionalId: string, date: string, durationMinutes: number, appointmentId?: string) => Promise<Array<{ time: string; available: boolean }>>;
  create: (booking: Booking, requestId: string) => Promise<Appointment>;
  detail: (id: string) => Promise<Detail>;
  updateStatus: (id: string, revision: number, status: Status) => Promise<Appointment>;
  reschedule: (id: string, revision: number, time: BookingTime) => Promise<Appointment>;
}
export interface PageContext {
  api: AgendaApi;
  workspace: Workspace;
  role: Role;
  path: (section: View | "detail", id?: string) => string;
}
