import { describe, expect, it } from "vitest";
import { normalizeCustomer, validateCustomer } from "./storefrontCustomer";

const customer = { customerName: " Ana López ", customerPhone: " +57 (301) 234-5678 ", address: " Calle 12, Cali " };

describe("storefront customer", () => {
  it("requires contact details for both methods and never supplies fallback data", () => {
    const blank = { customerName: "", customerPhone: "" };
    expect(normalizeCustomer(blank, "delivery")).toEqual({ ...blank, address: undefined });
    expect(Object.keys(validateCustomer(blank, "delivery"))).toEqual(["customerName", "customerPhone", "address"]);
    expect(Object.keys(validateCustomer(blank, "pickup"))).toEqual(["customerName", "customerPhone"]);
  });

  it("only sends the trimmed delivery address for home delivery", () => {
    const contact = { customerName: "Ana López", customerPhone: "+57 (301) 234-5678" };
    expect(normalizeCustomer(customer, "delivery")).toEqual({ ...contact, address: "Calle 12, Cali" });
    expect(normalizeCustomer(customer, "pickup")).toEqual({ ...contact, address: undefined });
    expect(validateCustomer(customer, "delivery")).toEqual({});
    expect(validateCustomer({ ...customer, address: "" }, "pickup")).toEqual({});
  });

  it("enforces real character counts and limits, including the phone digit count", () => {
    for (const customerName of ["  ", " a ", "a".repeat(121)]) {
      expect(validateCustomer({ ...customer, customerName }, "pickup").customerName).toBeTruthy();
    }
    for (const customerPhone of ["  ", "123-456", "abc3101234567", "+1234567890123456", "123+45678"]) {
      expect(validateCustomer({ ...customer, customerPhone }, "delivery").customerPhone).toBeTruthy();
    }
    for (const address of [undefined, "", "    ", " 12 34 ", "a".repeat(201)]) {
      expect(validateCustomer({ ...customer, address }, "delivery").address).toBeTruthy();
    }
    for (const customerPhone of ["1234567", "+123456789012345"]) {
      expect(validateCustomer({ customerName: "Zo", customerPhone, address: "Cll 12" }, "delivery")).toEqual({});
    }
  });
});
