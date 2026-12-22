import { InvalidPedidosDataError, InvalidPickupTransitionError } from './errors';

export const PICKUP_STATUSES = ['scheduled', 'assigned', 'incident', 'completed'] as const;
export type PickupStatus = (typeof PICKUP_STATUSES)[number];
export const PICKUP_NOTE_LIMIT = 300;

const TRANSITIONS: Record<PickupStatus, readonly PickupStatus[]> = {
  scheduled: ['assigned', 'incident', 'completed'],
  assigned: ['incident', 'completed'],
  incident: ['assigned', 'scheduled', 'completed'],
  completed: [],
};

export const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export const PICKUP_SLOTS = ['morning', 'afternoon'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type PickupSlot = (typeof PICKUP_SLOTS)[number];

interface PickupDetails {
  carrier: string;
  warehouse: string;
  packages: number;
}

export interface PickupInput extends PickupDetails {
  kind: 'occasional';
  date: string;
  timeSlot: string;
  dispatcher: string;
}

export interface RecurringPickupInput extends PickupDetails {
  days: Weekday[];
  address: string;
  dispatcherFirstName: string;
  dispatcherLastName: string;
  slot: PickupSlot;
  notes: string;
}

interface PickupRecord {
  id: string;
  businessId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Pickup extends PickupRecord, PickupInput {
  code: string;
  status: PickupStatus;
  statusNote?: string;
  updatedBy?: string;
  createdBy: string;
}

export interface RecurringPickup extends PickupRecord, RecurringPickupInput {
  enabled: boolean;
  updatedBy: string;
}

function required(value: string, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new InvalidPedidosDataError({ [field]: ['Required text'] });
  }
  return value.trim();
}

function details(input: PickupDetails): PickupDetails {
  if (!Number.isFinite(input.packages) || input.packages <= 0) {
    throw new InvalidPedidosDataError({ packages: ['Expected a positive number'] });
  }
  return {
    carrier: required(input.carrier, 'carrier'),
    warehouse: required(input.warehouse, 'warehouse'),
    packages: input.packages,
  };
}

export function transitionPickupStatus(
  pickup: Pickup,
  status: PickupStatus,
  actorEmail: string,
  now: Date,
  note?: string,
): Pickup {
  if (!PICKUP_STATUSES.includes(status)) {
    throw new InvalidPedidosDataError({ status: ['Unknown pickup status'] });
  }
  if (!TRANSITIONS[pickup.status].includes(status)) throw new InvalidPickupTransitionError();
  if (note != null && (typeof note !== 'string' || Array.from(note).length > PICKUP_NOTE_LIMIT)) {
    throw new InvalidPedidosDataError({ note: ['Expected text of at most 300 characters'] });
  }
  const next = { ...pickup, status, updatedBy: actorEmail, updatedAt: now };
  if (note?.trim()) next.statusNote = note.trim();
  else delete next.statusNote;
  return next;
}

export function normalizePickup(input: PickupInput): PickupInput {
  if (input.kind !== 'occasional') throw new InvalidPedidosDataError({ kind: ['Expected occasional'] });
  const date = required(input.date, 'date');
  const parsed = new Date(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new InvalidPedidosDataError({ date: ['Expected a valid calendar date (YYYY-MM-DD)'] });
  }
  return {
    ...details(input),
    kind: 'occasional',
    date,
    timeSlot: required(input.timeSlot, 'timeSlot'),
    dispatcher: required(input.dispatcher, 'dispatcher'),
  };
}

export function normalizeSchedule(input: RecurringPickupInput): RecurringPickupInput {
  if (!Array.isArray(input.days) || !input.days.length || input.days.some(day => !WEEKDAYS.includes(day))) {
    throw new InvalidPedidosDataError({ days: ['Choose at least one valid weekday'] });
  }
  if (!PICKUP_SLOTS.includes(input.slot)) throw new InvalidPedidosDataError({ slot: ['Invalid pickup slot'] });
  if (typeof input.notes !== 'string') throw new InvalidPedidosDataError({ notes: ['Expected text'] });
  return {
    ...details(input),
    days: WEEKDAYS.filter(day => input.days.includes(day)),
    address: required(input.address, 'address'),
    dispatcherFirstName: required(input.dispatcherFirstName, 'dispatcherFirstName'),
    dispatcherLastName: required(input.dispatcherLastName, 'dispatcherLastName'),
    slot: input.slot,
    notes: input.notes.trim(),
  };
}
