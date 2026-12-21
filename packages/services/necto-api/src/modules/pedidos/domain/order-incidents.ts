import { randomUUID } from 'node:crypto';
import { InvalidPedidosDataError, PedidosOrderNotFoundError } from './errors';
import { INCIDENT_RESOLUTIONS, type IncidentResolution, type OrderActor, type OrderDeliveryAttempt, type PedidosOrder } from './order';
import { buildTrailEntry } from './order-operations';

export interface ResolveIncidentInput {
  resolution: IncidentResolution;
  notes: string;
  recipientName: string;
  recipientPhone?: string;
  retryDate?: string;
  newAddress?: string;
  newCity?: string;
}

export type IncidentOrder = Pick<PedidosOrder,
  'id' | 'version' | 'code' | 'trackingNumber' | 'carrier' | 'customerName' | 'customerPhone' | 'address' | 'deliveryAttempts'
>;

export function projectIncident(order: IncidentOrder, attempt: OrderDeliveryAttempt) {
  const destination = attempt.destination ?? order.address;
  return {
    id: attempt.id,
    orderId: order.id,
    orderVersion: order.version,
    orderNumber: order.code,
    trackingNumber: attempt.trackingNumber ?? (order.trackingNumber || 'SIN-GUIA-' + order.code),
    carrier: attempt.carrier ?? order.carrier ?? '',
    customer: order.customerName,
    phone: order.customerPhone,
    address: [destination?.street, destination?.neighborhood, destination?.reference].filter(Boolean).join(', '),
    city: destination?.city || destination?.department || '',
    motive: attempt.motive,
    reason: attempt.detail || attempt.motiveLabel,
    detail: attempt.detail,
    outcome: attempt.outcome,
    status: attempt.status,
    createdAt: attempt.at,
    openedAt: attempt.openedAt,
    resolution: attempt.resolution,
    resolutionNotes: attempt.resolutionNotes,
    recipientName: attempt.recipientName,
    recipientPhone: attempt.recipientPhone,
    retryDate: attempt.retryDate,
    newAddress: attempt.newAddress,
    newCity: attempt.newCity,
    resolvedAt: attempt.resolvedAt,
    resolvedBy: attempt.resolvedBy,
  };
}

export function requireAttempt(order: PedidosOrder, id: string) {
  const attempt = order.deliveryAttempts.find(item => item.id === id);
  if (!attempt) throw new PedidosOrderNotFoundError();
  return attempt;
}

function updateAttempt(order: PedidosOrder, attempt: OrderDeliveryAttempt, now: Date): PedidosOrder {
  return {
    ...order,
    deliveryAttempts: order.deliveryAttempts.map(item => item.id === attempt.id ? attempt : item),
    updatedAt: now,
  };
}

export function openOrderIncident(order: PedidosOrder, id: string, now: Date): PedidosOrder {
  const attempt = requireAttempt(order, id);
  if (attempt.status !== 'pending') return order;
  return updateAttempt(order, { ...attempt, status: 'open', openedAt: now }, now);
}

export function resolveOrderIncident(
  order: PedidosOrder, id: string, input: ResolveIncidentInput, actor: OrderActor, now: Date, timezone: string,
): PedidosOrder {
  const attempt = requireAttempt(order, id);
  if (!['pending', 'open', 'rejected'].includes(attempt.status)) {
    throw new InvalidPedidosDataError({ status: ['Incident cannot be resolved in its current state'] });
  }

  const resolution = input.resolution;
  const notes = input.notes.trim();
  const recipientName = input.recipientName.trim();
  const recipientPhone = input.recipientPhone?.trim();
  const retryDate = input.retryDate?.trim();
  const newAddress = input.newAddress?.trim();
  const newCity = input.newCity?.trim();
  const errors: Record<string, string[]> = {};
  if (!INCIDENT_RESOLUTIONS.includes(resolution)) errors.resolution = ['Invalid resolution'];
  if (notes.length < 10 || notes.length > 50) errors.notes = ['Expected 10 to 50 characters'];
  if (recipientName.length < 3) errors.recipientName = ['Expected at least 3 characters'];
  if (recipientPhone && (!/^[+\d ()-]+$/.test(recipientPhone) || !/^\d{7,15}$/.test(recipientPhone.replace(/\D/g, '')))) {
    errors.recipientPhone = ['Expected 7 to 15 digits'];
  }
  if (resolution === 'date') {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);
    if (!retryDate || !/^\d{4}-\d{2}-\d{2}$/.test(retryDate) || !Number.isFinite(Date.parse(retryDate))
      || new Date(retryDate).toISOString().slice(0, 10) !== retryDate || retryDate < today) {
      errors.retryDate = ['Expected a valid local date today or later'];
    }
  } else if (retryDate) errors.retryDate = ['Unexpected retry date'];
  if (resolution === 'new_address' && !newAddress) errors.newAddress = ['New address is required'];
  if (resolution === 'change_city' && !newCity) errors.newCity = ['New city is required'];
  if (newCity && resolution !== 'change_city') errors.newCity = ['Unexpected city'];
  if (newAddress && resolution !== 'new_address' && resolution !== 'change_city') errors.newAddress = ['Unexpected address'];
  if (Object.keys(errors).length) throw new InvalidPedidosDataError(errors);

  const updated = updateAttempt(order, {
    ...attempt, status: 'resolved', resolution, resolutionNotes: notes, recipientName,
    destination: attempt.destination ?? order.address,
    ...(recipientPhone ? { recipientPhone } : {}),
    ...(retryDate ? { retryDate } : {}),
    ...(newAddress ? { newAddress } : {}),
    ...(newCity ? { newCity } : {}),
    resolvedAt: now, resolvedBy: actor.email,
  }, now);
  if (newCity || newAddress) {
    updated.address = {
      street: newAddress || order.address!.street,
      city: newCity || order.address?.city,
      ...(!newCity ? { department: order.address?.department } : {}),
    };
  }
  const action = 'Resolved delivery incident #' + attempt.attemptNumber + ' (' + resolution + ')';
  updated.operatorTrail = [...order.operatorTrail, buildTrailEntry(randomUUID, actor, action, now)];
  return updated;
}
