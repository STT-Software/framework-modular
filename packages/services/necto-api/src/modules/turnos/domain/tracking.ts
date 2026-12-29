import type { Queue } from './configuration';
import type { Ticket } from './ticket';
import type { TrackingRow } from './ticket.repository';

export type TrackingNotice = 'created' | 'approaching' | 'next' | 'called' | 'recalled' | 'update';
export interface TrackingMessage {
  kind: TrackingNotice;
  text: string;
  at: Date;
}
export interface TrackingKey { businessId: string; ticketId: string }
export interface TrackingAttempt {
  kind: 'created' | 'called';
  at: Date;
  requestId?: string;
  reason?: string;
}
export interface TrackingNoticeStatus extends Pick<TrackingAttempt, 'kind' | 'at' | 'reason'> {
  mode?: 'service' | 'template';
  attempts?: number;
  nextAttemptAt?: Date;
  status: 'queued' | 'sending' | 'uncertain' | 'accepted' | 'sent' | 'delivered' | 'read' | 'failed' | 'rejected';
}
export interface TrackingDelivery extends TrackingKey, TrackingMessage {
  deduplicationKey: string;
  phone: string | null;
  snapshot: TrackingSnapshot;
}
export abstract class TrackingChannel {
  abstract deliver(delivery: TrackingDelivery): Promise<boolean>;
  abstract isLive(businessId: string): boolean;
  abstract notices(key: TrackingKey): Promise<TrackingNoticeStatus[]>;
}
export abstract class TrackingRepository {
  abstract recordAttempt(key: TrackingKey, attempt: TrackingAttempt): Promise<void>;
  abstract attempts(key: TrackingKey): Promise<TrackingAttempt[]>;
  abstract record(key: TrackingKey, deduplicationKey: string, message: TrackingMessage): Promise<boolean>;
  abstract history(key: TrackingKey): Promise<TrackingMessage[]>;
  abstract saveLink(key: TrackingKey, hash: string, expiresAt: Date): Promise<void>;
  abstract resolveLink(hash: string, now: Date): Promise<TrackingKey | null>;
}

export interface TrackingSnapshot {
  code: string;
  queue: string;
  status: Ticket['status'];
  serving: string[];
  ahead: number | null;
  estimatedMinutes: number | null;
}

// Each active operator frees a slot after the remainder of their current turn,
// then once per average service time. A recall does not restart that clock.
export function trackingSnapshot(
  ticket: Pick<Ticket, 'id' | 'code' | 'status' | 'queueName'>,
  queue: Pick<Queue, 'name' | 'averageMinutes'> | undefined,
  line: readonly TrackingRow[],
  now: Date,
): TrackingSnapshot {
  const snapshot: TrackingSnapshot = {
    code: ticket.code, queue: queue?.name ?? ticket.queueName, status: ticket.status,
    serving: [], ahead: null, estimatedMinutes: null,
  };
  if (!queue || ticket.status !== 'waiting') return snapshot;
  const ahead = line.filter(row => row.status === 'waiting').findIndex(row => row.id === ticket.id);
  if (ahead < 0) return snapshot;
  const active = line.filter(row => row.status === 'attending');
  snapshot.serving = active.map(row => row.code);
  snapshot.ahead = ahead;
  const average = queue.averageMinutes;
  if (!active.length) {
    // No promise of an immediate call when the operator has not started.
    snapshot.estimatedMinutes = ahead ? ahead * average : null;
    return snapshot;
  }
  const slots = active.map(row => {
    const elapsed = row.calledAt ? Math.max(0, now.getTime() - row.calledAt.getTime()) : 0;
    return Math.max(1, average - Math.floor(elapsed / 60_000));
  }).sort((a, b) => a - b);
  snapshot.estimatedMinutes = slots[ahead % slots.length] + Math.floor(ahead / slots.length) * average;
  return snapshot;
}

export function trackingText(s: TrackingSnapshot, kind: TrackingNotice): string {
  const heading = `Tu turno es ${s.code} en ${s.queue}.`;
  if (s.status === 'attending') {
    return `${kind === 'recalled' ? 'Te volvemos a llamar' : '¡Es tu turno!'} ${heading} Acércate al punto de atención.`;
  }
  if (s.status !== 'waiting' || s.ahead === null) return '';
  const current = s.serving.length ? `Ahora atendemos ${s.serving.join(', ')}.` : 'No hay turnos en atención en este momento.';
  const position = s.ahead === 0 ? 'Eres la siguiente persona en la fila.' :
    s.ahead === 1 ? 'Hay una persona en espera antes que tú.' : `Hay ${s.ahead} personas en espera antes que tú.`;
  const eta = s.estimatedMinutes === null ? 'Mantente pendiente del llamado.' :
    `Te toca en aproximadamente ${s.estimatedMinutes} min${s.serving.length ? '' : ' desde que empiece la atención'}.`;
  return [heading, current, position, eta].join(' ');
}
