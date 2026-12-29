import { Injectable } from '@nestjs/common';
import { TrackingChannel, TrackingRepository, type TrackingDelivery } from '../domain/tracking';

/** This adapter only records a preview, never an outgoing request. */
@Injectable()
export class SimulatedWhatsAppChannel extends TrackingChannel {
  constructor(private readonly repository: TrackingRepository) { super(); }
  isLive() { return false; }
  async notices() { return []; }
  deliver({ businessId, ticketId, deduplicationKey, kind, text, at }: TrackingDelivery) {
    return this.repository.record({ businessId, ticketId }, deduplicationKey, { kind, text, at });
  }
}
