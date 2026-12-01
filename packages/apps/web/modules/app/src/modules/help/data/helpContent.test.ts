import { describe, expect, it } from "vitest";
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HELP_GUIDES,
  getArticlesByCategory,
  getHelpCategoryBySlug,
  groupArticlesBySection,
  searchHelpArticles,
} from "./helpContent";

describe("helpContent · categorized FAQ directory and guides", () => {
  it("provides non-empty articles for every help category", () => {
    expect(HELP_CATEGORIES).toHaveLength(6);
    for (const category of HELP_CATEGORIES) {
      const items = getArticlesByCategory(category.slug);
      expect(items.length).toBeGreaterThanOrEqual(2);
      const groups = groupArticlesBySection(items);
      expect(groups.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("finds categories by slug and searches articles accent-insensitively", () => {
    expect(getHelpCategoryBySlug("accesos-y-equipo")?.title).toBe("Accesos OTP y equipo");
    expect(getHelpCategoryBySlug("inexistente")).toBeUndefined();

    const otpResults = searchHelpArticles("codigo temporal", "accesos-y-equipo");
    expect(otpResults).toHaveLength(1);
    expect(otpResults[0]?.id).toBe("temporary-code");

    const legalResults = searchHelpArticles("ley 1581");
    expect(legalResults.some((item) => item.id === "data-rights")).toBe(true);
    expect(searchHelpArticles("")).toHaveLength(HELP_ARTICLES.length);
  });

  it("provides complete step-by-step NECTO guides for all three tracks", () => {
    expect(HELP_GUIDES.map((g) => g.id)).toEqual(["primeros-pasos", "pedidos", "turnos"]);
    for (const guide of HELP_GUIDES) {
      expect(guide.steps.length).toBeGreaterThanOrEqual(3);
    }
  });
});
