import { agendaRequest } from "../api";
import type { AgendaApi, DateFilter, Role } from "./model";

const query = (values: Record<string, string | number | undefined>) =>
  "?" + new URLSearchParams(Object.entries(values).flatMap(([key, value]) => value == null ? [] : [[key, String(value)]])).toString();

export function operationApi(businessId: string, role: Role): AgendaApi {
  const root = `/operation/${role}`;
  const call = <T,>(path = "", method: "GET" | "POST" | "PATCH" = "GET", body?: unknown) =>
    agendaRequest<T>(businessId, root + path, method, body);
  const appointment = (id: string) => `/appointments/${encodeURIComponent(id)}`;
  return {
    workspace: () => call(),
    home: () => call("/home"),
    list: (view, filter) => call("/appointments" + query({ ...filter, view })),
    insights: (filter: DateFilter) => call("/analytics" + query({ ...filter })),
    availability: () => call("/availability"),
    updateAvailability: (professionalId, revision, hours) => call("/availability/" + encodeURIComponent(professionalId), "PATCH", { ...hours, revision }),
    team: () => call("/team"),
    slots: (professionalId, date, durationMinutes, appointmentId) => call("/slots" + query({ professionalId, date, durationMinutes, appointmentId })),
    create: (booking, requestId) => call("/appointments", "POST", { ...booking, requestId }),
    detail: (id) => call(appointment(id)),
    updateStatus: (id, revision, status) => call(appointment(id) + "/status", "PATCH", { revision, status }),
    reschedule: (id, revision, time) => call(appointment(id) + "/reschedule", "PATCH", { ...time, revision }),
  };
}
