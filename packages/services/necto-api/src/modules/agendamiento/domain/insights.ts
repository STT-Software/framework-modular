import { RELEASED_STATUSES, STATUSES, addDays, daysBetween, minute, workingRanges, type Appointment } from './appointment';
import type { Professional } from './configuration';

export function summarize(appointments: Appointment[], professionals: Professional[], from: string, to: string) {
  const dates = Array.from({ length: daysBetween(from, to) + 1 }, (_, offset) => addDays(from, offset));
  const statuses = STATUSES.map(status => ({ status, count: appointments.filter(row => row.status === status).length }));
  const trend = dates.map(date => ({ date, count: 0 }));
  const counts = new Map(trend.map(row => [row.date, row]));
  const clients = new Map<string, number>();
  const minutesByProfessional = new Map<string, number>();
  let virtual = 0;
  let inPerson = 0;
  for (const appointment of appointments) {
    counts.get(appointment.date)!.count++;
    if (appointment.status === 'completed') {
      const phone = appointment.clientPhone.replace(/^\+/, '');
      clients.set(phone, (clients.get(phone) ?? 0) + 1);
    }
    if (appointment.status !== 'cancelled') {
      if (appointment.modality === 'virtual') virtual++;
      else inPerson++;
    }
    if (RELEASED_STATUSES.includes(appointment.status)) continue;
    minutesByProfessional.set(appointment.professionalId, (minutesByProfessional.get(appointment.professionalId) ?? 0) + appointment.durationMinutes);
  }
  return {
    total: appointments.length, clients: clients.size, returning: [...clients.values()].filter(count => count > 1).length,
    statuses, trend, virtual, inPerson,
    occupancy: professionals.map(professional => {
      const capacity = dates.reduce((sum, date) => sum + workingRanges(professional, date).reduce((minutes, range) => minutes + minute(range.end) - minute(range.start), 0), 0);
      const bookedMinutes = minutesByProfessional.get(professional.id) ?? 0;
      return { id: professional.id, name: professional.name, bookedMinutes, capacity, percentage: capacity ? Math.round(bookedMinutes * 100 / capacity) : null };
    }),
  };
}
