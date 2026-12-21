import { describe, expect, it } from "vitest";
import { formatCOP } from "./order";
import { storefrontTotals, toCents } from "./money";

describe("COP display", () => {
  it.each([
    [0, "$ 0"], [-0.001, "$ 0"], [30000, "$ 30.000"], [-15000, "-$ 15.000"],
    [30000.3, "$ 30.000,30"], [60000.6, "$ 60.000,60"], [37000.75, "$ 37.000,75"],
    [30000.300000000003, "$ 30.000,30"], [60000.00000000001, "$ 60.000"],
    [-0.05, "-$ 0,05"], [1.005, "$ 1,01"],
  ] as const)("formats %s as %s", (value, expected) => {
    expect(formatCOP(value)).toBe(expected);
  });
});

describe("storefront totals", () => {
  const delivery = { shippingPricingMode: "fixed", flatShippingFee: 7000, freeShippingThreshold: 50000 };

  it("shows the same cents in the cart, receipt and checkout", () => {
    const subtotal = 3 * toCents(10000.25);
    const cart = storefrontTotals(subtotal, false, delivery);
    const checkout = { total: 37000.75 };
    const receipt = storefrontTotals(subtotal, false, delivery, checkout);
    for (const { total } of [cart, receipt, checkout]) {
      expect(total).toBe(37000.75);
      expect(formatCOP(total)).toBe("$ 37.000,75");
    }
    expect(storefrontTotals(subtotal, false, null, checkout).total).toBe(checkout.total);
  });

  it("rounds ten percent to cents before checking free shipping", () => {
    const free = { ...delivery, shippingPricingMode: "free_from", freeShippingThreshold: 27000.67 };
    expect(storefrontTotals(3000075, true, free)).toEqual({
      subtotal: 30000.75, discount: 3000.08, shippingFee: 0, total: 27000.67,
    });
  });
});
