import type { StorefrontOrder } from "../api/pedidosOperationApi";

export type { StorefrontOrder };
export type Customer = Pick<StorefrontOrder, "customerName" | "customerPhone" | "address">;
export type CustomerErrors = Partial<Record<keyof Customer, string>>;

export const customerMessages = {
  customerName: "Escribe tu nombre completo con al menos 2 caracteres y hasta 120.",
  customerPhone: "Ingresa un teléfono de 7 a 15 dígitos. Puedes usar + al inicio, espacios, guiones y paréntesis.",
  address: "Escribe la dirección completa de entrega con al menos 5 caracteres y hasta 200.",
};

export function normalizeCustomer(customer: Customer, modality: StorefrontOrder["modality"]): Customer {
  return {
    customerName: customer.customerName.trim(),
    customerPhone: customer.customerPhone.trim(),
    address: modality === "delivery" ? customer.address?.trim() : undefined,
  };
}

function hasText(value: string, min: number, max: number) {
  return [...value].length <= max && [...value.replace(/\s/g, "")].length >= min;
}

export function validateCustomer(customer: Customer, modality: StorefrontOrder["modality"]): CustomerErrors {
  const { customerName, customerPhone, address } = normalizeCustomer(customer, modality);
  const errors: CustomerErrors = {};
  if (!hasText(customerName, 2, 120)) errors.customerName = customerMessages.customerName;
  if (customerPhone.length > 60 || !/^\+?[0-9 ()-]+$/.test(customerPhone) ||
      !/^\d{7,15}$/.test(customerPhone.replace(/\D/g, ""))) {
    errors.customerPhone = customerMessages.customerPhone;
  }
  if (modality === "delivery" && !hasText(address ?? "", 5, 200)) errors.address = customerMessages.address;
  return errors;
}
