import type { WhatsAppTurnNotice } from '../../whatsapp/public';
import type { TrackingDelivery } from '../domain/tracking';

/** Translate an automatic milestone only. No preview text, personal notes or private URL leave Turnos. */
export function toWhatsAppTurnNotice(delivery: TrackingDelivery): WhatsAppTurnNotice | null {
  const { businessId, ticketId, phone, kind, snapshot, deduplicationKey, at } = delivery;
  if (!phone || (kind !== 'created' && kind !== 'called')) return null;
  if (snapshot.status !== (kind === 'created' ? 'waiting' : 'attending')) return null;
  return {
    module: 'turnos', event: kind === 'created' ? 'turn-created' : 'turn-called',
    businessId, ticketId, deduplicationKey, occurredAt: at, code: snapshot.code,
    recipient: { kind: 'phone', value: phone },
  };
}
