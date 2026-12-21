// Keep the same decimal rounding as the Pedidos domain before doing arithmetic.
export function toCents(amount: number): number {
  const [value, exponent = "0"] = Math.abs(amount).toString().split("e");
  const cents = Math.round(Number(`${value}e${Number(exponent) + 2}`));
  return cents === 0 ? 0 : Math.sign(amount) * cents;
}

export function roundMoney(amount: number): number {
  return toCents(amount) / 100;
}

export function moneyDifference(left: number, right: number): number {
  return (toCents(left) - toCents(right)) / 100;
}

export function parseMoney(value: string): number | null {
  const amount = Number(value);
  if (!value.trim() || !Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(toCents(amount))) return null;
  return roundMoney(amount) === amount ? amount : null;
}

export function merchandiseTotals(
  items: readonly { quantity: number; unitPrice: number }[],
  extraCharges: readonly { amount: number }[],
) {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * toCents(item.unitPrice), 0);
  const extras = extraCharges.reduce((sum, charge) => sum + toCents(charge.amount), 0);
  return { subtotal: subtotal / 100, extrasTotal: extras / 100, merchandiseTotal: (subtotal + extras) / 100 };
}

export function orderTotal(merchandise: number, shipping: number): number {
  return Math.max(0, toCents(merchandise) + toCents(shipping)) / 100;
}

export function storefrontTotals(
  subtotalCents: number,
  promotion: boolean,
  delivery: { shippingPricingMode: string; flatShippingFee: number; freeShippingThreshold: number } | null,
  receipt?: { total: number } | null,
) {
  const discountCents = promotion ? Math.round(subtotalCents / 10) : 0;
  const merchandiseCents = subtotalCents - discountCents;
  const chargeShipping = delivery && (delivery.shippingPricingMode === "fixed" ||
    (delivery.shippingPricingMode === "free_from" && merchandiseCents < toCents(delivery.freeShippingThreshold)));
  const shippingFee = chargeShipping ? roundMoney(delivery.flatShippingFee) : 0;
  return {
    subtotal: subtotalCents / 100,
    discount: discountCents / 100,
    shippingFee,
    total: receipt ? roundMoney(receipt.total) : orderTotal(merchandiseCents / 100, shippingFee),
  };
}
