import { describe, expect, it } from "vitest";
import {
  countFilledOptionalFields,
  draftCategoryLabel,
  EMPTY_DRAFT,
  fromBusiness,
  hasOptionalIdentityError,
  serverFieldErrors,
  stepOf,
  toInput,
  validateBoss,
  validateIdentity,
  type BusinessDraft,
} from "./draft";
import { MODULES, moduleInfo } from "./catalog";
import type { Business } from "./types";

function makeDraft(overrides: Partial<BusinessDraft> = {}): BusinessDraft {
  return {
    ...EMPTY_DRAFT,
    name: "Casa Oliva",
    category: "gastronomy",
    modules: ["turnos"],
    boss: { name: "Laura Martínez", email: "laura@casaoliva.com" },
    ...overrides,
  };
}

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: "biz-1",
    name: "Casa Oliva",
    legalName: "Casa Oliva S.A.S.",
    taxId: "900.123.456-7",
    phone: "+57 300 123 4567",
    address: "Calle 10 # 5-20",
    supportEmail: "hola@casaoliva.com",
    website: "https://casaoliva.com",
    category: "gastronomy",
    categoryOther: null,
    currency: "COP",
    timezone: "America/Bogota",
    modules: ["reservas", "pedidos"],
    status: "active",
    boss: {
      name: "Laura Martínez",
      email: "laura@casaoliva.com",
      assignedAt: "2026-01-10T12:00:00.000Z",
    },
    summary: { hasActivity: false },
    createdAt: "2026-01-10T12:00:00.000Z",
    updatedAt: "2026-01-10T12:00:00.000Z",
    ...overrides,
  };
}

describe("business draft validation and serialization", () => {
  it("offers only available modules and keeps archived assignments out of edits", () => {
    expect(MODULES.map(({ id }) => id)).toEqual(["turnos", "pedidos"]);
    const business = makeBusiness({ modules: ["reservas", "agendamiento", "referidos", "inventario", "turnos"] });
    expect(fromBusiness(business).modules).toEqual(["turnos"]);
    expect(toInput(makeDraft({ modules: business.modules }))?.modules).toEqual(["turnos"]);
    expect(moduleInfo("inventario")).toBeUndefined();
    expect(business.modules).toHaveLength(5);
  });

  describe("validateIdentity", () => {
    it("accepts a valid minimal draft without optional fields", () => {
      expect(validateIdentity(makeDraft())).toEqual({});
    });

    it("requires name (min 2 chars), category, and custom label when category is other", () => {
      expect(validateIdentity(makeDraft({ name: "A", category: "" }))).toEqual({
        name: expect.any(String),
        category: expect.any(String),
      });

      expect(validateIdentity(makeDraft({ category: "other", categoryOther: " " }))).toEqual({
        categoryOther: expect.any(String),
      });

      expect(validateIdentity(makeDraft({ category: "other", categoryOther: "Floristería" }))).toEqual({});
    });

    it("validates optional fiscal and contact fields only when provided", () => {
      const errors = validateIdentity(
        makeDraft({
          taxId: "12",
          phone: "123",
          supportEmail: "not-an-email",
          website: "casaoliva.com",
        }),
      );

      expect(errors).toEqual({
        taxId: expect.any(String),
        phone: expect.any(String),
        supportEmail: expect.any(String),
        website: expect.any(String),
      });
      expect(hasOptionalIdentityError(errors)).toBe(true);
    });

    it("accepts valid optional fiscal and contact fields", () => {
      const errors = validateIdentity(
        makeDraft({
          legalName: "Casa Oliva S.A.S.",
          taxId: "900 123 456-7",
          phone: "+57 300 123 4567",
          supportEmail: "hola@casaoliva.com",
          address: "Calle 10 # 5-20",
          website: "https://casaoliva.com",
        }),
      );

      expect(errors).toEqual({});
      expect(hasOptionalIdentityError(errors)).toBe(false);
    });
  });

  describe("validateBoss", () => {
    it("returns per-field errors for invalid name and email", () => {
      expect(validateBoss({ name: "A", email: "invalid" })).toEqual({
        name: expect.any(String),
        email: expect.any(String),
      });
    });

    it("returns an empty object when both name and email are valid", () => {
      expect(validateBoss({ name: "Laura Martínez", email: "LAURA@casaoliva.com" })).toEqual({});
    });
  });

  describe("toInput and fromBusiness", () => {
    it("normalizes whitespace, case, and optional nulls in toInput", () => {
      const input = toInput(
        makeDraft({
          name: "  Casa Oliva  ",
          legalName: "   ",
          taxId: " 900 123 456-7 ",
          phone: " +57 300 123 4567 ",
          supportEmail: " Hola@CasaOliva.COM ",
          address: "",
          website: "  https://casaoliva.com  ",
          category: "other",
          categoryOther: "  Panadería artesanal  ",
          boss: { name: "  Laura Martínez ", email: "  LAURA@CasaOliva.com " },
        }),
      );

      expect(input).toEqual({
        name: "Casa Oliva",
        legalName: null,
        taxId: "900123456-7",
        phone: "+57 300 123 4567",
        address: null,
        supportEmail: "hola@casaoliva.com",
        website: "https://casaoliva.com",
        category: "other",
        categoryOther: "Panadería artesanal",
        currency: "COP",
        timezone: "America/Bogota",
        modules: ["turnos"],
        boss: { name: "Laura Martínez", email: "laura@casaoliva.com" },
      });
    });

    it("clears categoryOther when category is not other and throws when incomplete", () => {
      const input = toInput(makeDraft({ category: "retail", categoryOther: "Ignored" }));
      expect(input.categoryOther).toBeNull();

      expect(() => toInput(makeDraft({ category: "" }))).toThrow("The draft is not complete");
      expect(() => toInput(makeDraft({ boss: null }))).toThrow("The draft is not complete");
    });

    it("hydrates a BusinessDraft cleanly from a Business response", () => {
      const business = makeBusiness({ legalName: null, website: null });
      const draft = fromBusiness(business);

      expect(draft).toEqual({
        name: "Casa Oliva",
        legalName: "",
        taxId: "900.123.456-7",
        phone: "+57 300 123 4567",
        supportEmail: "hola@casaoliva.com",
        address: "Calle 10 # 5-20",
        website: "",
        category: "gastronomy",
        categoryOther: "",
        currency: "COP",
        timezone: "America/Bogota",
        modules: ["pedidos"],
        boss: { name: "Laura Martínez", email: "laura@casaoliva.com" },
      });
      expect(countFilledOptionalFields(draft)).toBe(4);
      expect(draftCategoryLabel(draft)).toBe("Gastronomía");
    });
  });

  describe("serverFieldErrors and stepOf", () => {
    it("maps server validation paths including granular boss.name and boss.email fields", () => {
      const mapped = serverFieldErrors({
        name: ["Required"],
        currency: ["Unsupported"],
        modules: ["Invalid"],
        "boss.name": ["Too short"],
        "boss.email": ["Invalid email"],
        unknownField: ["Ignored"],
      });

      expect(mapped).toEqual({
        name: expect.any(String),
        currency: expect.any(String),
        modules: expect.any(String),
        bossName: expect.any(String),
        bossEmail: expect.any(String),
      });
    });

    it("maps top-level boss errors and routes every field to the right step", () => {
      expect(serverFieldErrors({ boss: ["Required"] })).toEqual({ boss: expect.any(String) });

      expect(stepOf("name")).toBe(0);
      expect(stepOf("currency")).toBe(0);
      expect(stepOf("timezone")).toBe(0);
      expect(stepOf("taxId")).toBe(0);
      expect(stepOf("modules")).toBe(1);
      expect(stepOf("boss")).toBe(2);
      expect(stepOf("bossName")).toBe(2);
      expect(stepOf("bossEmail")).toBe(2);
    });
  });
});
