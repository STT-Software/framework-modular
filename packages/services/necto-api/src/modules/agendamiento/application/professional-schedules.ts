import { isDeepStrictEqual } from 'node:util';
import { AgendaError, minute, slotStarts, type BookingTime } from '../domain/appointment';
import type { AppointmentRepository } from '../domain/appointment.repository';
import type { Professional } from '../domain/configuration';

export async function assertProfessionalSchedules(
  appointments: AppointmentRepository,
  businessId: string,
  now: Pick<BookingTime, 'date' | 'time'>,
  previous: readonly Professional[],
  next: readonly Professional[],
): Promise<void> {
  const nextById = new Map(next.map(professional => [professional.id, professional]));
  const changed = previous.filter(professional => {
    const candidate = nextById.get(professional.id);
    return !candidate || candidate.slotMinutes !== professional.slotMinutes ||
      !isDeepStrictEqual(candidate.availability, professional.availability);
  });
  if (!changed.length) return;

  const open = await appointments.listOpenFrom(businessId, now.date, changed.map(professional => professional.id));
  const incompatible = open.some(appointment => {
    if (appointment.date === now.date && minute(appointment.time) + appointment.durationMinutes <= minute(now.time)) return false;
    const professional = nextById.get(appointment.professionalId);
    return !professional || !slotStarts(professional, appointment.date, appointment.durationMinutes).includes(appointment.time);
  });
  if (incompatible) {
    throw new AgendaError('conflict', 'agenda-open-appointments', 'Move or cancel open appointments before changing the professional schedule');
  }
}
