import { InvalidPedidosDataError } from './errors';

// Shift the decimal representation before rounding so half cents such as 1.005 round away from zero.
export function toCents(amount: number): number {
  const [value, exponent = '0'] = Math.abs(amount).toString().split('e');
  const cents = Math.round(Number(`${value}e${Number(exponent) + 2}`));
  if (!Number.isSafeInteger(cents)) {
    throw new InvalidPedidosDataError({ total: ['Amount exceeds the safe monetary range'] });
  }
  return cents === 0 ? 0 : Math.sign(amount) * cents;
}

export function fromCents(cents: number): number {
  const amount = cents / 100;
  if (toCents(amount) !== cents) {
    throw new InvalidPedidosDataError({ total: ['Amount cannot be represented to the cent'] });
  }
  return amount;
}

export function roundMoney(amount: number): number {
  return fromCents(toCents(amount));
}

export function moneyDifference(left: number, right: number): number {
  return fromCents(toCents(left) - toCents(right));
}
