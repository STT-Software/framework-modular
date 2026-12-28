import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArticleTutorial } from "../components/ArticleTutorial";
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HELP_GUIDES,
  getArticlesByCategory,
  getHelpArticleById,
  getHelpCategoryBySlug,
  getRelatedArticles,
  groupArticlesBySection,
  searchHelpArticles,
  searchHelpCatalog,
} from "./helpContent";

describe("helpContent · Markdown articles, catalog search and guides", () => {
  it("loads and parses all Markdown articles across the 6 categories", () => {
    expect(HELP_CATEGORIES).toHaveLength(6);
    expect(HELP_ARTICLES).toHaveLength(13);

    for (const category of HELP_CATEGORIES) {
      const items = getArticlesByCategory(category.slug);
      expect(items.length).toBeGreaterThanOrEqual(2);
      const groups = groupArticlesBySection(items);
      expect(groups.length).toBeGreaterThanOrEqual(1);
    }

    for (const article of HELP_ARTICLES) {
      expect(article.blocks.length).toBeGreaterThan(0);
      expect(article.plainText.length).toBeGreaterThan(20);
      expect(article.readTime.length).toBeGreaterThan(0);
      expect(getHelpArticleById(article.id)).toBe(article);

      // Every declared relatedId must point to an existing Markdown article
      for (const relatedId of article.relatedIds) {
        expect(getHelpArticleById(relatedId)).toBeDefined();
      }
      expect(getRelatedArticles(article)).toHaveLength(article.relatedIds.length);
    }
  });

  it("finds categories by slug and searches articles accent-insensitively", () => {
    expect(getHelpCategoryBySlug("accesos-y-equipo")?.title).toBe("Accesos OTP y equipo");
    expect(getHelpCategoryBySlug("inexistente")).toBeUndefined();

    const otpResults = searchHelpArticles("codigo temporal", "accesos-y-equipo");
    expect(otpResults.length).toBeGreaterThanOrEqual(1);
    expect(otpResults[0]?.id).toBe("accesos-codigo-temporal");

    const legalResults = searchHelpArticles("ley 1581");
    expect(legalResults.some((item) => item.id === "legal-documentos-y-datos")).toBe(true);
    expect(searchHelpArticles("")).toHaveLength(HELP_ARTICLES.length);
  });

  it("searches across both Markdown articles and step-by-step guides simultaneously", () => {
    const catalog = searchHelpCatalog("turnos");
    expect(catalog.articles.length).toBeGreaterThanOrEqual(2);
    expect(catalog.guides.some((guide) => guide.id === "turnos")).toBe(true);
    expect(catalog.totalCount).toBe(catalog.articles.length + catalog.guides.length);
  });

  it("limits module examples and searchable terms to Turnos and Pedidos", () => {
    for (const term of ["Agendamiento", "Agenda", "Citas", "Inventario", "Referidos", "Reservas"]) {
      expect(searchHelpCatalog(term).totalCount).toBe(0);
    }
    const instructions = getHelpArticleById("accesos-otp-administradores")?.plainText;
    expect(instructions).toContain("Turnos");
    expect(instructions).toContain("Pedidos");
  });

  it("keeps the written onboarding steps without showing outdated registration or business videos", () => {
    const renderTutorial = (articleId: string) => renderToStaticMarkup(createElement(ArticleTutorial, { articleId }));
    const registration = searchHelpArticles("teléfono personal", "gestion-de-cuenta")[0];
    expect(registration?.id).toBe("cuenta-registro");
    expect(registration?.plainText).toContain("código de seis dígitos");
    expect(registration?.plainText).toContain("Omitir");
    expect(registration?.plainText).toContain("sin documento de identidad ni teléfono personal");
    expect(renderTutorial("cuenta-registro")).toBe("");

    const business = searchHelpArticles("crear negocio")[0];
    expect(business?.id).toBe("negocios-crear-y-editar");
    expect(business?.plainText).toContain("Turnos");
    expect(business?.plainText).toContain("Ahora no");
    expect(business?.plainText).toContain("Revisar invitación");
    expect(business?.plainText).toContain("Configuración → Integraciones → WhatsApp");
    expect(business?.relatedIds).toContain("negocios-whatsapp");
    expect(searchHelpCatalog("Conectar WhatsApp").guides.map(({ id }) => id)).toContain("primeros-pasos");
    expect(renderTutorial("negocios-crear-y-editar")).toBe("");
    expect(renderTutorial("accesos-otp-administradores")).toContain("accesos-otp.mp4");
  });

  it("finds the WhatsApp demo without suggesting real deliveries or customer numbers", () => {
    const whatsapp = searchHelpArticles("Conectar WhatsApp")[0];
    expect(whatsapp?.id).toBe("negocios-whatsapp");
    expect(searchHelpArticles("plantillas de WhatsApp")[0]).toBe(whatsapp);
    expect(whatsapp?.plainText).toContain("Configuración → Integraciones → WhatsApp");
    expect(whatsapp?.plainText).toContain("línea ficticia");
    expect(whatsapp?.plainText).toContain("no se conecta a Meta ni envía mensajes reales");
    expect(whatsapp?.plainText).toContain("{{codigo}}");
    expect(whatsapp?.plainText).toContain("Los operadores no tienen acceso");
  });

  it("provides complete step-by-step NECTO guides with category deep links", () => {
    expect(HELP_GUIDES.map((g) => g.id)).toEqual(["primeros-pasos", "pedidos", "turnos"]);
    for (const guide of HELP_GUIDES) {
      expect(guide.steps.length).toBeGreaterThanOrEqual(3);
      expect(getHelpCategoryBySlug(guide.categorySlug)).toBeDefined();
    }
  });
});
