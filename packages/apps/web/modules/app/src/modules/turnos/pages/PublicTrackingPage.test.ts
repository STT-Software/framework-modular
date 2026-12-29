import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HelmetProvider, type HelmetServerState } from "react-helmet-async";
import { StaticRouter } from "react-router";
import { expect, it } from "vitest";
import PublicTrackingPage from "./PublicTrackingPage";

it("keeps the tracking fragment out of the page content, title and metadata", () => {
  const token = "T".repeat(41) + "-_";
  const context: { helmet?: HelmetServerState } = {};
  const html = renderToStaticMarkup(createElement(StaticRouter, {
    location: "/turnos/seguimiento#" + token,
    children: createElement(HelmetProvider, { context }, createElement(PublicTrackingPage)),
  }));
  expect(html).toContain("Este enlace es privado.");
  expect(html).toContain('role="status"');
  expect(html).not.toContain(token);
  expect(context.helmet?.title.toString()).toContain("Necto · Mi turno");
  expect(context.helmet?.title.toString()).not.toContain(token);
  expect(context.helmet?.meta.toString()).toContain("Consulta el avance de tu turno.");
  expect(context.helmet?.meta.toString()).not.toContain(token);
});
