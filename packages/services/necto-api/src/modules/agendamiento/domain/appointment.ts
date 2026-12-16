import { DomainError } from '../../../platform/errors/domain-error';
import { DAYS, type Professional, type Rules } from './configuration';

export const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'no_show'] as const;
export type AppointmentStatus = typeof STATUSES[number];
export const OPEN_STATUSES: readonly AppointmentStatus[] = ['pending', 'confirmed'];
export const RELEASED_STATUSES: readonly AppointmentStatus[] = ['cancelled', 'no_show'];

export interface AppointmentDraft {
  professionalId: string;
  clientName: string;
  clientPhone: string;
  service: string;
  date: string;
  time: string;
  durationMinutes: Rules['durationMinutes'];
  modality: Exclude<Rules['modality'], 'both'>;
  notes?: string;
}

export interface Appointment extends AppointmentDraft {
  id: string;
  businessId: string;
  status: AppointmentStatus;
  revision: number;
  createdBy: string;
}

export type BookingTime = Pick<AppointmentDraft, 'date' | 'time' | 'durationMinutes'>;

export class AgendaError extends DomainError {
  constructor(readonly kind: 'invalid' | 'conflict' | 'forbidden' | 'not-found', readonly code: string, message: string) {
    super(message);
  }
}

const dayMs = 86_400_000;
export function dateValue(date: string): number {
  const value = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(value) || new Date(value).toISOString().slice(0, 10) !== date) {
    throw new AgendaError('invalid', 'invalid-date', 'Enter a valid date');
  }
  return value;
}

export function addDays(date: string, count: number): string {
  return new Date(dateValue(date) + count * dayMs).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return (dateValue(to) - dateValue(from)) / dayMs;
}

export function localTime(at: Date, timezone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` };
}

export function minute(time: string): number {
  const [hour, value] = time.split(':').map(Number);
  return hour * 60 + value;
}

export function timeAt(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function workingRanges(professional: Professional, date: string) {
  const index = (new Date(dateValue(date)).getUTCDay() + 6) % 7;
  return professional.availability.find(workday => workday.day === DAYS[index])?.ranges ?? [];
}

export function slotStarts(professional: Professional, date: string, duration: number): string[] {
  return workingRanges(professional, date).flatMap(({ start, end }) => {
    const times: string[] = [];
    for (let value = minute(start); value + duration <= minute(end); value += professional.slotMinutes) {
      times.push(timeAt(value));
    }
    return times;
  }).sort();
}

export function isPast(slot: Pick<BookingTime, 'date' | 'time'>, now: Pick<BookingTime, 'date' | 'time'>): boolean {
  return slot.date < now.date || (slot.date === now.date && slot.time < now.time);
}

export function overlaps(first: BookingTime, second: BookingTime): boolean {
  if (first.date !== second.date) return false;
  const start = minute(first.time);
  const other = minute(second.time);
  return start < other + second.durationMinutes && other < start + first.durationMinutes;
}

export function slotAvailability(
  professional: Professional, date: string, durationMinutes: BookingTime['durationMinutes'], now: Pick<BookingTime, 'date' | 'time'>,
  rows: Appointment[], excludeId?: string,
) {
  const occupied = rows.filter(row => row.id !== excludeId && !RELEASED_STATUSES.includes(row.status));
  return slotStarts(professional, date, durationMinutes).map(time => {
    const slot = { date, time, durationMinutes };
    const past = isPast(slot, now);
    return { time, past, available: !past && !occupied.some(row => overlaps(row, slot)) };
  });
}

export const transitions: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  pending: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [], cancelled: [], no_show: [],
};
