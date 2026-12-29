import type { WhatsAppContact } from './channel';
import type { Purpose } from './permission-store';

export interface WhatsAppConsentDecision {
  businessId: string;
  recipient: WhatsAppContact;
  purpose: Purpose;
  decision: 'granted' | 'revoked';
  /** Stable ID of the recorded form decision, never the phone or form contents. */
  reference: string;
}

/** Server-only. A contact field, menu choice or incoming greeting is never permission to send notifications. */
export abstract class WhatsAppConsent {
  /** The server may pin a new decision to the creation time of its operation across transaction retries. */
  abstract record(input: WhatsAppConsentDecision, decidedAt?: Date): Promise<void>;
}
