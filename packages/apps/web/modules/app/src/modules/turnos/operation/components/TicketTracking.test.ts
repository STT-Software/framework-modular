import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Ticket, TrackingNotice, TrackingView } from "../types";
import { TicketTracking } from "./TicketTracking";

const remote = vi.hoisted(() => vi.fn());
vi.mock("../hooks/useRemote", () => ({ useRemote: remote }));
vi.mock("../stores/operation.store", () => ({ operationStore: {} }));
vi.mock("@/shell/icons", () => ({ ChevronDownIcon: () => null, HorizontaLDots: () => null }));

const at = "2026-12-29T15:00:00.000Z";
function render(overrides: Partial<TrackingView> = {}) {
  const data: TrackingView = {
    snapshot: { code: "A-001", queue: "Caja", status: "waiting", serving: [], ahead: 0, estimatedMinutes: null },
    simulated: false, whatsappConsent: true, notices: [], preview: "Vista local", messages: [],
    ...overrides,
  };
  remote.mockReturnValue({ data, loading: false, error: null, reload: vi.fn() });
  const ticket = { id: "ticket-id", status: data.snapshot.status, customer: { phone: "+12025550123" } } as Ticket;
  return renderToStaticMarkup(createElement(TicketTracking, { ticket }));
}

describe("turn WhatsApp tracking", () => {
  it("keeps the simulated preview separate from real delivery and allows refreshing a called ticket", () => {
    const html = render({
      snapshot: { code: "A-001", queue: "Caja", status: "attending", serving: [], ahead: null, estimatedMinutes: null },
      notices: [{ kind: "created", status: "delivered", at }, { kind: "called", status: "accepted", at }],
      messages: [{ kind: "update", text: "Prueba local", at }],
    });
    expect(html).toMatch(/Turno creado.*Entregado.*Llamado.*Aceptado por Meta/);
    expect(html).toContain("Actualizar");
    expect(html).toContain("Simular aviso");
    expect(html).toContain("sin enviar mensajes al cliente");
    expect(html).toMatch(/Avisos simulados.*Prueba local/);
    expect(html).not.toMatch(/ticket-id|0123|No se envían mensajes reales/);
  });

  it("distinguishes a missing opt-in from a pending lookup and a simulation", () => {
    expect(render({ whatsappConsent: false })).toContain("no tiene autorización");
    expect(render()).toContain("Aún no hay avisos registrados");
    const simulated = render({ simulated: true });
    expect(simulated).toContain("Simulación");
    expect(simulated).not.toContain("Avisos automáticos");
  });

  it("labels the mode reported for each notice separately from its delivery status", () => {
    const html = render({ notices: [
      { kind: "created", status: "accepted", mode: "service", at },
      { kind: "called", status: "queued", mode: "template", at },
    ] });
    expect(html).toMatch(/Turno creado.*Aceptado por Meta.*Respuesta de servicio.*Llamado.*En cola.*Plantilla de utilidad/);
    expect(html).not.toMatch(/Entregado|Leído/);
  });

  it("does not infer a delivery mode for earlier notices", () => {
    const html = render({ notices: [{ kind: "created", status: "accepted", at }] });
    expect(html).not.toMatch(/Respuesta de servicio|Plantilla de utilidad/);
  });

  it("distinguishes a scheduled retry from a first attempt and keeps its date separate from the last change", () => {
    const nextAttemptAt = "2026-12-29T15:00:30.000Z";
    const notice: TrackingNotice = { kind: "created", status: "queued", mode: "service", at };
    const queued = render({ notices: [{ ...notice, attempts: 0 }] });
    expect(queued).toContain("En cola");
    expect(queued).not.toMatch(/Reintento programado|Próximo intento|0 intentos/);
    const retry = render({ notices: [{ ...notice, attempts: 1, nextAttemptAt }] });
    expect(retry).toContain("Reintento programado");
    expect(retry).toContain("1 intento");
    expect(retry).toContain(`dateTime="${at}"`);
    expect(retry).toContain(`Próximo intento el <time dateTime="${nextAttemptAt}"`);
    expect(retry).not.toMatch(/En cola|Entregado|Leído|Reenviar/);
    expect(render({ notices: [{ ...notice, nextAttemptAt: "unknown" }] })).not.toMatch(/Invalid Date|unknown|Reintento programado/);
  });

  it.each([
    ["stale-event", "estado actual del turno"], ["opted-out", "retiró su autorización"],
    ["consent-required", "autorización vigente"], ["service-window-closed", "24 horas"],
    ["template-required", "plantilla de utilidad aprobada"], ["line-mismatch", "línea del negocio"],
    ["channel-unavailable", "no está disponible"], ["module-disabled", "Turnos está deshabilitado"],
  ])("shows that the automatic attempt stopped on %s without suggesting another send", (reason, explanation) => {
    const html = render({
      snapshot: { code: "A-001", queue: "Caja", status: "cancelled", serving: [], ahead: null, estimatedMinutes: null },
      notices: [{ kind: "called", status: "failed", at, reason, attempts: 2, nextAttemptAt: at }], preview: "",
    });
    expect(html).toContain("Envío detenido");
    expect(html).toContain("2 intentos");
    expect(html).toContain("al comprobar su vigencia");
    expect(html).toContain(explanation);
    expect(html).not.toContain(reason);
    expect(html).not.toMatch(/Falló el envío|Reintento programado|Próximo intento|Reenviar|Entregado|Leído/);
  });

  it("never infers a retry or a local stop from an uncertain or confirmed outcome", () => {
    const notice = { kind: "called", at, attempts: 2, nextAttemptAt: at, reason: "stale-event" } as const;
    const uncertain = render({ notices: [{ ...notice, status: "uncertain" }] });
    expect(uncertain).toContain("no lo repetirá automáticamente");
    expect(uncertain).not.toMatch(/Envío detenido|Próximo intento|Entregado|Leído/);
    const delivered = render({ notices: [{ ...notice, status: "delivered" }] });
    expect(delivered).toContain("Entregado");
    expect(delivered).not.toMatch(/Envío detenido|Próximo intento|stale-event/);
  });

  it.each([
    ["queued", "En cola"], ["sending", "Enviando"], ["uncertain", "Envío sin confirmar"],
    ["sent", "Enviado"], ["read", "Leído"], ["failed", "Falló el envío"],
  ] as const)("shows %s independently of a closed ticket's preview", (status, label) => {
    const html = render({
      snapshot: { code: "A-001", queue: "Caja", status: "completed", serving: [], ahead: null, estimatedMinutes: null },
      notices: [{ kind: "called", status, at }], preview: "",
    });
    expect(html).toContain(label);
    expect(html).not.toMatch(/Simular aviso|Entregado/);
  });

  it.each([
    ["template-required", "Sin una conversación activa de Turnos, este aviso necesita una plantilla aprobada"],
    ["service-window-closed", "24 horas desde el último mensaje del cliente"], ["stale-event", "estado actual del turno"],
    ["consent-required", "autorización vigente"], ["opted-out", "retiró su autorización"],
    ["channel-unavailable", "no está disponible"], ["internal-id", "administrador del negocio"],
  ])("explains a rejected notice without exposing the raw reason %s", (reason, explanation) => {
    const notice: TrackingNotice = { kind: "created", status: "rejected", at, reason };
    const html = render({ notices: [notice] });
    expect(html).toContain("Sin enviar");
    expect(html).toContain(explanation);
    expect(html).not.toContain(reason);
  });
});
