import { InvalidPedidosDataError } from './errors';
import { normalizePhoneDigits } from './order-operations';
import type { StorefrontOrder } from './storefront';

export function trimCustomerValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function hasText(value: string, min: number, max: number) {
  return [...value].length <= max && [...value.replace(/\s/g, '')].length >= min;
}

export const customerRules = {
  customerName: {
    valid: (value: string) => hasText(value, 2, 120),
    message: 'Customer name must have at least 2 non-space characters and at most 120 characters',
  },
  customerPhone: {
    valid: (value: string) => value.length <= 60 && /^\+?[0-9 ()-]+$/.test(value)
      && /^\d{7,15}$/.test(normalizePhoneDigits(value)),
    message: 'Phone number must contain 7 to 15 digits with optional spaces, hyphens, parentheses and leading +',
  },
  address: {
    valid: (value: string) => hasText(value, 5, 200),
    message: 'Delivery address must have at least 5 non-space characters and at most 200 characters',
  },
};

export function normalizeStorefrontOrder(input: StorefrontOrder): StorefrontOrder {
  const customerName = trimCustomerValue(input.customerName);
  const customerPhone = trimCustomerValue(input.customerPhone);
  const address = input.modality === 'delivery' ? trimCustomerValue(input.address) : undefined;
  const fields: Record<string, string[]> = {};
  if (!customerRules.customerName.valid(customerName)) fields.customerName = [customerRules.customerName.message];
  if (!customerRules.customerPhone.valid(customerPhone)) fields.customerPhone = [customerRules.customerPhone.message];
  if (address !== undefined && !customerRules.address.valid(address)) fields.address = [customerRules.address.message];
  if (Object.keys(fields).length) throw new InvalidPedidosDataError(fields);
  return { ...input, customerName, customerPhone, address };
}
