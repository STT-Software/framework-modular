import { Injectable } from '@nestjs/common';
import { TrackingChannel, TrackingRepository, type TrackingDelivery } from '../domain/tracking';

/** This adapter only records a preview. A future provider needs business credentials and verified consent. */
@Injectable()
export class SimulatedWhatsAppChannel extends TrackingChannel {
  constructor(private readonly repository: TrackingRepository) { super(); }
  deliver({ businessId, ticketId, deduplicationKey, kind, text, at }: TrackingDelivery) {
    return this.repository.record({ businessId, ticketId }, deduplicationKey, { kind, text, at });
  }
}
