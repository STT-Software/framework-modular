import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoutesFromElements, matchRoutes, StaticRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ModuleBoundary } from "@/app/ModuleBoundary";
import { renderModuleRoutes } from "@/app/ModuleRoutes";
import { modules } from "@/app/modules";
import { RoleGuideTrigger } from "@/components/auth/AuthRoleTabs";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";

vi.mock("@/shell/icons", () => ({ ChevronDownIcon: () => null, HorizontaLDots: () => null }));

const publicModules = modules.filter((module) => !module.requiresSuperAdmin);
const publicRoutes = createRoutesFromElements(renderModuleRoutes(publicModules));

describe("public entry routes", () => {
  it.each([
    ["/", "landing"],
    ["/acceso", "access-entry"],
    ["/business/app/cafe", "business-dashboard"],
    ["/business/setup/cafe/integrations", "business-setup"],
    ["/business/setup/cafe/integrations/whatsapp", "business-setup"],
    ["/business/app/cafe/modules", "business-dashboard"],
    ["/business/app/cafe/turnos/dashboard", "turnos"],
    ["/turnos/seguimiento#" + "T".repeat(43), "turnos"],
    ["/business/app/cafe/pedidos/dashboard", "orders-config"],
    ["/super/login", "super-admin-auth"],
    ["/business/access", "business-access"],
    ["/super/register", "super-admin-auth"],
  ])("resolves %s to the public %s module boundary", (path, moduleId) => {
    const element = matchRoutes(publicRoutes, path)?.at(-1)?.route.element;

    expect(isValidElement(element) && element.type).toBe(ModuleBoundary);
    expect(isValidElement<{ moduleId: string }>(element) && element.props.moduleId).toBe(moduleId);
  });

  it("does not register the private turn tracking key as a page path parameter", () => {
    expect(matchRoutes(publicRoutes, "/turnos/seguimiento/" + "T".repeat(43))).toBeNull();
  });

  it.each([
    "/agendamiento/reservar/cafe",
    "/business/agendamiento/cafe/review",
    "/business/app/cafe/agendamiento",
    "/business/app/cafe/agendamiento/home",
    "/business/app/cafe/reservas",
    "/business/app/cafe/referidos",
    "/business/app/cafe/inventario",
    "/business/operator/cafe/agendamiento/home",
  ])("does not register the hidden route %s", (path) => {
    expect(matchRoutes(publicRoutes, path)).toBeNull();
  });

  it("registers the public home and role selector once each", () => {
    const paths = modules.flatMap((module) => module.routes.map((route) => route.path));

    expect(paths.filter((path) => path === "/")).toHaveLength(1);
    expect(paths.filter((path) => path === ACCESS_ENTRY_PATH)).toHaveLength(1);
  });

  it.each(["/super/login", "/business/access"])("links from %s to the role selector", (location) => {
    const markup = renderToStaticMarkup(
      createElement(StaticRouter, { location }, createElement(RoleGuideTrigger)),
    );

    expect(markup).toContain(`href="${ACCESS_ENTRY_PATH}"`);
    expect(markup).toContain("¿Qué rol elijo?");
  });
});
