import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import PricingSections, { PlanCards, PlanComparison } from "./PricingSections";
import { MotionStudio } from "./MotionStudio";
import { ProposalSection } from "./ProposalSection";
import type { LandingModuleId } from "./previewData";
import { useProposal } from "./useProposal";
import {
  demoDraft,
  getCommercialEmail,
  getCommercialMailto,
  getProposalDraft,
  readProposalModules,
  saveProposalModules,
} from "./commercialData";

function ProposalPreview() {
  return createElement(ProposalSection, useProposal());
}

describe("landing plan selection", () => {
  it("connects only explicitly chosen modules to the brand", () => {
    const renderStudio = (selection: LandingModuleId[]) => renderToStaticMarkup(
      createElement(MotionStudio, { proposal: { selection, setIncluded: vi.fn() }, select: vi.fn() }),
    );
    const empty = renderStudio([]);
    expect(empty.match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(empty).not.toContain("nx-beam");
    expect(empty).toContain("Ejemplo · Turnos + Pedidos");
    const selected = renderStudio(["orders"]);
    expect(selected.match(/class="nx-beam"/g)).toHaveLength(1);
    expect(selected).not.toContain("nx-example");
    expect(selected).toContain("Quitar Pedidos de mi plan");
    expect(selected).toContain("Añadir Turnos a mi plan");
    expect(selected).not.toMatch(/Inventario|Citas|Reservas|Referidos|Agendamiento/);
  });

  it("starts with no selected plan or highlighted comparison column", () => {
    const page = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(PricingSections, { proposal: { selection: [], setIncluded: vi.fn() } }) }));
    expect(page).not.toContain('data-selected="true"');
    expect(page).not.toMatch(/name="nl-plan"[^>]+checked=""/);
    expect(page).not.toContain("Recomendado");
    expect(page).not.toContain("Nombre oficial del plan");
    expect(page).toContain('href="#propuesta"');
    expect(page).toMatch(/<details[^>]*id="comparar-planes"[^>]*><summary>Comparar opciones de plan/);
    expect(page).not.toMatch(/<details[^>]* open/);
    expect(page.match(/aria-expanded="false"/g)).toHaveLength(4);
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
    expect(modules).toContain("Turnos");
    expect(modules).toContain("Pedidos");
    expect(modules).not.toMatch(/Inventario|Citas|Reservas|Referidos|Agendamiento/);
    expect(modules).not.toContain("Reportes y seguimiento");
    expect(features).toContain('aria-pressed="true">Funcionalidades');
    expect(features).toContain("Reportes y seguimiento");
    expect(features).not.toMatch(/Turnos|Pedidos/);
  });
});

describe("landing proposal", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("disables requests with no modules selected", () => {
    const page = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(ProposalPreview) }));
    expect(page).toContain("0 módulos elegidos");
    expect(page).not.toContain("nl-proposal-track");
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
    saveProposalModules(["queues", "referrals", "orders", "inventory", "scheduling", "appointments", "orders"]);
    expect(readProposalModules()).toEqual(["orders", "queues"]);
    const page = renderToStaticMarkup(createElement(StaticRouter, { location: "/", children: createElement(ProposalPreview) }));
    expect(page).toContain("2 módulos elegidos");
    expect(page.match(/aria-label="Quitar /g)).toHaveLength(2);
    expect(page).toContain('aria-label="Quitar Pedidos"');
    expect(page).toContain('aria-label="Quitar Turnos"');
    expect(page).not.toMatch(/Inventario|Citas|Reservas|Referidos|Agendamiento/);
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
    const draft = getProposalDraft(["queues", "orders", "scheduling", "orders"]);
    const url = new URL(getCommercialMailto(draft, "necto+demo@example.test"));
    expect(decodeURIComponent(url.pathname)).toBe("necto+demo@example.test");
    expect(url.searchParams.get("subject")).toBe("Solicitud de propuesta para Necto");
    expect(url.searchParams.get("body")).toContain("- Pedidos\r\n- Turnos\r\n");
    expect(url.searchParams.get("body")).not.toMatch(/Agendamiento|Inventario/);
    expect(getProposalDraft(["inventory", "queues"]).subject).toBe("Consulta sobre Turnos en Necto");
    expect(new URL(getCommercialMailto(demoDraft, "")).pathname).toBe("");
    expect(getCommercialEmail(" demo@example.test \n")).toBe("demo@example.test");
    expect(getCommercialEmail("demo@example.test?bcc=another@example.test")).toBeUndefined();
  });
});
