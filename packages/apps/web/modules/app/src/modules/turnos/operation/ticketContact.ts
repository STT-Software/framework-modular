import type { CreateTicketBody } from "./api/operationApi";
import { contactPhoneError, internationalPhoneError } from "./messages";

export interface TicketContact {
  phone: string;
  consent: "unchecked" | "accepted" | "reconfirm";
}

export const emptyContact: TicketContact = { phone: "", consent: "unchecked" };
const normalizePhone = (phone: string) => phone.replace(/[\s().-]/g, "");

/** A change of recipient needs a new decision, even if the original number is entered again. */
export function changePhone(contact: TicketContact, phone: string): TicketContact {
  const changed = normalizePhone(phone) !== normalizePhone(contact.phone);
  return { phone, consent: changed && contact.consent === "accepted" ? "reconfirm" : contact.consent };
}

/** The server also checks the numbering plan for the supplied country. */
export function ticketContactFields({ phone, consent }: TicketContact): Pick<CreateTicketBody, "customerPhone" | "whatsappConsent"> | string {
  const customerPhone = normalizePhone(phone);
  const whatsappConsent = consent === "accepted";
  if (whatsappConsent && !/^\+[1-9]\d{6,14}$/.test(customerPhone)) return internationalPhoneError;
  if (!phone.trim()) return { whatsappConsent: false };
  if (!/^\+?\d{7,15}$/.test(customerPhone)) return contactPhoneError;
  return { customerPhone, whatsappConsent };
}
