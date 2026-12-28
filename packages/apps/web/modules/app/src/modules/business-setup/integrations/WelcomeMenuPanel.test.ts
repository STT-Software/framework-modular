import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WelcomeMenu } from "./menu";
import { MenuConfirmation, WelcomeMenuPanel } from "./WelcomeMenuPanel";
import { useWelcomeMenu, type PreviewStep } from "./useWelcomeMenu";

vi.mock("./useWelcomeMenu", () => ({ useWelcomeMenu: vi.fn() }));

const example: WelcomeMenu = {
  available: false, enabled: false, modules: ["turnos"], greeting: "Hello <test>",
  buttons: [{ id: "turnos", title: "Turnos" }, { id: "advisor", title: "Asesor" }],
};

function render(menu: WelcomeMenu = example, steps: PreviewStep[] | null = null) {
  vi.mocked(useWelcomeMenu).mockReturnValue({
    menu, busy: null, error: null, steps, previewError: null, testing: false,
    settings: vi.fn(), tryMessage: vi.fn(), resetPreview: vi.fn(),
  });
  return renderToStaticMarkup(createElement(WelcomeMenuPanel, { businessId: "example" }));
}

describe("welcome menu controls", () => {
  it("displays server-provided options, activation eligibility and the rules without opening the chat", () => {
    const html = render();
    for (const label of ["Menú de bienvenida", "Hello &lt;test&gt;", "Turnos", "Asesor", "Finalizar",
      "24 horas sin actividad", "Probar sin enviar", 'aria-expanded="false"']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Activar menú");
    expect(html).not.toContain("Probar mensaje");
    expect(render({ ...example, available: true })).toContain("Activar menú");
    expect(render({ ...example, available: true, modules: [] })).not.toContain("Activar menú");
    expect(render({ ...example, enabled: true })).toContain("Desactivar menú");
  });

  it("explains the real audience before confirming activation", () => {
    const html = renderToStaticMarkup(createElement(MenuConfirmation, {
      enable: true, saving: false, cancel: vi.fn(), confirm: vi.fn(),
    }));
    expect(html).toContain("respuestas automáticas reales");
    expect(html).toContain("solo a los teléfonos de prueba autorizados");
    expect(html).toContain("Confirmar activación");
    expect(html).toContain("Cancelar");
  });

  it("shows only the latest response choices and distinguishes a silent route from a generated message", () => {
    const step: PreviewStep = {
      message: { text: "Hi!" }, label: "Hi!", result: { state: "menu", reply: "Welcome", buttons: example.buttons },
    };
    const open = render(example, [step]);
    expect(open).toContain("Prueba sin envío");
    expect(open).toContain('role="log"');
    expect(open).toContain('aria-label="Mensaje de prueba"');
    expect(open).toContain('maxLength="300"');
    expect(open).toContain(">Turnos</button>");
    expect(open).toContain("Cerrar prueba");
    const silent = render(example, [step, {
      message: { choice: "turnos" }, label: "Turnos", result: { state: "turnos", reply: null, buttons: [] },
    }]);
    expect(silent).toContain("Sin respuesta automática");
    expect(silent).not.toContain(">Turnos</button>");
    const full = render(example, Array(20).fill(step));
    expect(full).not.toContain("Probar mensaje");
    expect(full).toContain("Reiniciar");
  });
});
