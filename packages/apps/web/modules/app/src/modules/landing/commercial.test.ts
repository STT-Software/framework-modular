import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import PricingSections, { PlanCards, PlanComparison } from "./PricingSections";
import { ProposalSection } from "./ProposalSection";
import {
  demoDraft,
  getCommercialEmail,
  getCommercialMailto,
  getProposalDraft,
  readProposalModules,
  saveProposalModules,
} from "./commercialData";

describe("landing plan selection", () => {
  it("opens on the recommended plan with the same comparison column selected", () => {
    const page = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(PricingSections) }));
    expect(page).toMatch(/data-selected="true" data-recommended="true"/);
    expect(page).toMatch(/id="nl-plan-recommended"[^>]+checked=""/);
    expect(page).toMatch(/<th scope="col" data-selected="true"><button[^>]*>Plan destacado/);
    expect(page).not.toContain("Nombre oficial del plan");
    expect(page).toContain('href="#propuesta"');
    expect(page).toContain('href="#comparar-planes"');
    expect(page.match(/aria-expanded="true"/g)).toHaveLength(1);
    expect(page.match(/aria-expanded="false"/g)).toHaveLength(5);
  });

  it("renders a different selected card and column and respects the annual period", () => {
    const cards = renderToStaticMarkup(createElement(PlanCards, { billing: "annual", selectedPlan: "third", onSelectPlan: vi.fn() }));
    const comparison = renderToStaticMarkup(createElement(PlanComparison, { selectedPlan: "third", filter: "all", onFilter: vi.fn(), onSelectPlan: vi.fn() }));
    expect(cards).toMatch(/id="nl-plan-third"[^>]+checked=""/);
    expect(cards.match(/>Consulta el valor anual</g)).toHaveLength(2);
    expect(cards).not.toContain(">Consulta el valor mensual<");
    expect(comparison).toMatch(/<th scope="col" data-selected="true"><button[^>]*>Configuración flexible/);
    expect(comparison).toContain("Por confirmar");
  });

  it("limits the comparison to modules or features as selected", () => {
    const modules = renderToStaticMarkup(createElement(PlanComparison, { selectedPlan: "first", filter: "modules", onFilter: vi.fn(), onSelectPlan: vi.fn() }));
    const features = renderToStaticMarkup(createElement(PlanComparison, { selectedPlan: "first", filter: "features", onFilter: vi.fn(), onSelectPlan: vi.fn() }));
    expect(modules).toContain('aria-pressed="true">Módulos');
    expect(modules).toContain("Referidos");
    expect(modules).not.toContain("Reportes y seguimiento");
    expect(features).toContain('aria-pressed="true">Funcionalidades');
    expect(features).toContain("Reportes y seguimiento");
    expect(features).not.toContain("Referidos");
  });
});

describe("landing proposal", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("disables requests with no modules selected", () => {
    const page = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(ProposalSection) }));
    expect(page).toContain("0 de 6");
    expect(page.match(/disabled=""/g)).toHaveLength(1);
    expect(page).not.toContain("mailto:");
  });

  it("restores valid unique module selections from session storage and enables the draft", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    });
    saveProposalModules(["orders", "referrals", "orders"]);
    expect(readProposalModules()).toEqual(["referrals", "orders"]);
    const page = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(ProposalSection) }));
    expect(page).toContain("2 de 6");
    expect(page).toMatch(/href="mailto:[^"]*Pedidos/);
    expect(page).not.toContain('disabled=""');
  });

  it("tolerates invalid data and blocked browser storage", () => {
    vi.stubGlobal("window", { sessionStorage: { getItem: () => '{"malformed":"orders"}' } });
    expect(readProposalModules()).toEqual([]);
    vi.stubGlobal("window", { get sessionStorage() { throw new Error("Storage blocked"); } });
    expect(readProposalModules()).toEqual([]);
    expect(() => saveProposalModules(["orders"])).not.toThrow();
  });

  it("encodes the email draft with only the chosen modules and an optional commercial recipient", () => {
    const draft = getProposalDraft(["scheduling", "orders", "scheduling"]);
    const url = new URL(getCommercialMailto(draft, "necto+demo@example.test"));
    expect(decodeURIComponent(url.pathname)).toBe("necto+demo@example.test");
    expect(url.searchParams.get("subject")).toBe("Solicitud de propuesta para Necto");
    expect(url.searchParams.get("body")).toContain("- Agendamiento\r\n- Pedidos\r\n");
    expect(url.searchParams.get("body")).not.toContain("Inventario");
    expect(getProposalDraft(["inventory"]).subject).toBe("Consulta sobre Inventario en Necto");
    expect(new URL(getCommercialMailto(demoDraft, "")).pathname).toBe("");
    expect(getCommercialEmail(" demo@example.test \n")).toBe("demo@example.test");
    expect(getCommercialEmail("demo@example.test?bcc=another@example.test")).toBeUndefined();
  });
});
