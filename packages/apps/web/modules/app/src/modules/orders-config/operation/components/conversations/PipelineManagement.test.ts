import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { emptyFilters, pipelineMetrics } from "../../domain/pipeline";
import { Metrics } from "./PipelineManagement";

it("shows order metrics without appointments even when a previous count is present", () => {
  const markup = renderToStaticMarkup(createElement(Metrics, {
    stats: pipelineMetrics([], 0), filters: emptyFilters, projected: 0, visits: 12, agendaError: "",
  }));
  expect(markup).toContain("Tasa de cierre");
  expect(markup).not.toMatch(/Agenda|Citas a 7 días/i);
});
