import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProcessSection } from "./StorySections";
import { stories } from "./scenes";
import { examples, getModule } from "./moduleExamples";
import { demoModules, landingModules } from "./previewData";
import { describe, expect, it } from "vitest";
import { getTabIndex, landingNavigation } from "./landingData";

describe("landing navigation", () => {
  it("links each scene to a different existing product view", () => {
    expect(new Set(stories.map(story => story.id)).size).toBe(stories.length);
    for (const story of stories) {
      expect(demoModules[story.id]).toBeDefined();
      expect(story.action).toBeTruthy();
      expect(story.result).toBeTruthy();
    }
  });

  it("provides a connection and a trial for every module in the catalog", () => {
    expect(landingModules).toHaveLength(6);
    expect(Object.keys(examples).sort()).toEqual(landingModules.map(module => module.id).sort());
    for (const { id } of landingModules) {
      const example = examples[id];
      expect(getModule(example.next).id).not.toBe(id);
      expect(example.connection).toBeTruthy();
      expect(example.action).toBeTruthy();
      expect(example.result).toBeTruthy();
    }
  });

  it("keeps the main sections in public navigation order", () => {
    expect(landingNavigation.map(item => item.target)).toEqual(["modulos", "necto", "plataforma", "planes"]);
  });

  it("supports wrapping and endpoints in the platform tab list", () => {
    expect(getTabIndex("ArrowRight", 6, 7)).toBe(0);
    expect(getTabIndex("ArrowLeft", 0, 7)).toBe(6);
    expect(getTabIndex("Home", 3, 7)).toBe(0);
    expect(getTabIndex("End", 3, 7)).toBe(6);
    expect(getTabIndex("Tab", 3, 7)).toBeUndefined();
  });
});

describe("getting started guide", () => {
  it("shows all three steps at once without controls or progress indicators", () => {
    const guide = renderToStaticMarkup(createElement(ProcessSection));
    expect(guide.match(/<li>/g)).toHaveLength(3);
    expect(guide).toMatch(/1\. Elige.*2\. Solicita.*3\. Empieza/);
    expect(guide).not.toMatch(/<button|<a |<progress|role="progressbar"| hidden/);
  });
});
