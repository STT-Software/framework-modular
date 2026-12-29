import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { TurnosError } from "../../api/turnosApi";
import { contactPhoneError, internationalPhoneError, operationErrorMessage } from "../messages";
import { changePhone, emptyContact, ticketContactFields } from "../ticketContact";
import { CreateSection } from "./CreateSection";

vi.mock("@/shell/icons", () => ({ ChevronDownIcon: () => null, HorizontaLDots: () => null }));
vi.mock("../stores/operation.store", () => ({
  operationStore: {
    businessId: "shop", businessName: "Panadería del Parque",
    queues: [{ id: "counter", status: "active", name: "Mostrador", color: "blue", fields: [] }],
  },
}));

describe("turn notification consent", () => {
  it("displays the active business, the limited purpose and the opt-out, without requiring a phone or preselecting consent", () => {
    const html = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(CreateSection) }));
    expect(html).toContain("Acepto recibir por WhatsApp avisos de Panadería del Parque sobre la creación y el llamado de mi turno.");
    expect(html).toContain("BAJA");
    const checkbox = html.match(/<input[^>]+id="nd-client-whatsapp-consent"[^>]*>/)?.[0];
    expect(checkbox).toContain('type="checkbox"');
    expect(checkbox).not.toMatch(/ (?:checked|required)=/);
    const phone = html.match(/<input[^>]+id="nd-client-phone"[^>]*>/)?.[0];
    expect(phone).toContain('type="tel"');
    expect(phone).not.toContain(" required=");
    expect(phone).toContain('value=""');
  });

  it("allows an absent, local or international contact number without granting permission", () => {
    expect(ticketContactFields(emptyContact)).toEqual({ whatsappConsent: false });
    expect(ticketContactFields(changePhone(emptyContact, " 300 123-4567 "))).toEqual({ customerPhone: "3001234567", whatsappConsent: false });
    expect(ticketContactFields(changePhone(emptyContact, "+57 (300) 123.4567"))).toEqual({ customerPhone: "+573001234567", whatsappConsent: false });
    expect(ticketContactFields(changePhone(emptyContact, "300abc1234567"))).toBe(contactPhoneError);
  });

  it.each(["", "3001234567", "+012345678", "+123456", "+1234567890123456", "+57A3001234567", "+57+3001234567"])(
    "requires an international number for an opted-in ticket (%s)",
    (phone) => expect(ticketContactFields({ consent: "accepted", phone })).toBe(internationalPhoneError),
  );

  it("keeps consent across formatting changes but clears it when the recipient changes", () => {
    const formatted = changePhone({ phone: "+573001234567", consent: "accepted" }, "+57 (300) 123-4567");
    expect(ticketContactFields(formatted)).toEqual({ customerPhone: "+573001234567", whatsappConsent: true });
    const changed = changePhone(formatted, "+57 300 123 4568");
    expect(ticketContactFields(changed)).toEqual({ customerPhone: "+573001234568", whatsappConsent: false });
    expect(ticketContactFields(changePhone(changed, formatted.phone))).toEqual({ customerPhone: "+573001234567", whatsappConsent: false });
  });

  it("explains a country-specific validation error returned by the server", () => {
    const error = new TurnosError("validation", 400, "Invalid ticket", {
      customerPhone: ["customerPhone must be a valid international phone number for WhatsApp"],
    }, "invalid-ticket");
    expect(operationErrorMessage(error)).toBe(internationalPhoneError);
  });

  it("asks the operator to check the original ticket when a retry changes the decision", () => {
    const error = new TurnosError("validation", 400, "Invalid ticket", {
      clientRequestId: ["clientRequestId was already used for another turn"],
    }, "invalid-ticket");
    expect(operationErrorMessage(error)).toContain("Revisa «Mis turnos»");
  });
});
