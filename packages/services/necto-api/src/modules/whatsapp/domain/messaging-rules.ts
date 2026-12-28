import { isValidPhoneNumber } from 'libphonenumber-js/max';
import type { WhatsAppContact } from './channel';
import { WINDOW_MS } from './conversation';

export function validContact(recipient: WhatsAppContact): boolean {
  if (!recipient || typeof recipient.value !== 'string'
    || Object.keys(recipient).some(key => key !== 'kind' && key !== 'value')) return false;
  if (recipient.kind === 'phone') return /^\+[1-9]\d{6,14}$/.test(recipient.value) && isValidPhoneNumber(recipient.value);
  return recipient.kind === 'bsuid' && /^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(recipient.value);
}

/** Use only the signed inbound's provider time, never receipt, send, retry, or caller time. */
export function windowEndsAt(inbound: Date | undefined, now: Date): Date | null {
  if (!inbound) return null;
  const age = now.getTime() - inbound.getTime();
  return age >= 0 && age < WINDOW_MS ? new Date(inbound.getTime() + WINDOW_MS) : null;
}
