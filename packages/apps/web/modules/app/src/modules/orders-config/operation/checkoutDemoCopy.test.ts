import { describe, expect, it } from "vitest";
import { CHECKOUT_DEMO_COPY } from "./checkoutDemoCopy";

describe("CHECKOUT_DEMO_COPY", () => {
  it("explicitly discloses demonstration mode before both storefront and checkout payment actions", () => {
    expect(CHECKOUT_DEMO_COPY.storefrontNotice).toMatch(/demostración/i);
    expect(CHECKOUT_DEMO_COPY.storefrontNotice).toMatch(/no realiza cobros reales/i);
    expect(CHECKOUT_DEMO_COPY.storefrontCta).toMatch(/demostración/i);

    expect(CHECKOUT_DEMO_COPY.checkoutHeaderBadge).toMatch(/demostración/i);
    expect(CHECKOUT_DEMO_COPY.checkoutBannerBody).toMatch(/simula/i);
    expect(CHECKOUT_DEMO_COPY.checkoutBannerBody).toMatch(/no realiza cobros reales/i);
    expect(CHECKOUT_DEMO_COPY.checkoutBannerBody).toMatch(/Caja/i);

    expect(CHECKOUT_DEMO_COPY.cardButtonLabel).toMatch(/simular/i);
    expect(CHECKOUT_DEMO_COPY.pseButtonLabel).toMatch(/simular/i);
    expect(CHECKOUT_DEMO_COPY.modalNotice).toMatch(/sin cobro real/i);
    expect(CHECKOUT_DEMO_COPY.approvedBody).toMatch(/pendiente de pago/i);
  });
});
