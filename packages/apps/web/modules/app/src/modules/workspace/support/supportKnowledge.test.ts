import { describe, expect, it } from "vitest";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_FALLBACK_REPLY,
  SUPPORT_FAQS,
  SUPPORT_QUICK_TOPICS,
  filterSupportFaqs,
  replyToSupportQuestion,
} from "./supportKnowledge";

describe("supportKnowledge · filterSupportFaqs", () => {
  it("returns all FAQ items when query is empty and no category is selected", () => {
    expect(filterSupportFaqs("", null)).toHaveLength(SUPPORT_FAQS.length);
    expect(filterSupportFaqs("   ", null)).toHaveLength(SUPPORT_FAQS.length);
  });

  it("filters strictly by category when a category pill is selected", () => {
    for (const category of SUPPORT_CATEGORIES) {
      const results = filterSupportFaqs("", category);
      expect(results.length).toBeGreaterThan(0);
      expect(results.every((item) => item.category === category)).toBe(true);
    }
  });

  it("matches queries case- and accent-insensitively", () => {
    const moduleResults = filterSupportFaqs("modulos", null);
    expect(moduleResults.map((item) => item.id)).toContain("available-modules");
    expect(moduleResults.map((item) => item.id)).toContain("manage-modules");

    const codeResults = filterSupportFaqs("CODIGO TEMPORAL", null);
    expect(codeResults.map((item) => item.id)).toContain("temporary-access-code");
  });

  it("combines category and query filters together", () => {
    const results = filterSupportFaqs("codigo", "Accesos OTP");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((item) => item.category === "Accesos OTP")).toBe(true);
    expect(results.map((item) => item.id)).toContain("temporary-access-code");

    const mismatch = filterSupportFaqs("csv", "Módulos");
    expect(mismatch).toEqual([]);
  });

  it("returns an empty list when no FAQ matches the query", () => {
    expect(filterSupportFaqs("facturacion satelital inexistente", null)).toEqual([]);
  });
});

describe("supportKnowledge · replyToSupportQuestion", () => {
  it("explains how to get help when a message contains only an attachment", () => {
    const reply = replyToSupportQuestion("[Archivo adjunto: foto.png]");
    expect(reply).toContain("no puede leer archivos");
    expect(reply).toContain("Describe tu consulta");
    expect(reply).toContain("WhatsApp");
    expect(reply).toContain("soporte@necto.co");
    expect(reply).not.toContain("Exportar CSV");
  });

  it("ignores attachment labels and filenames for both exact and keyword matches", () => {
    const attachment = "\n[Archivo adjunto: exportar [directorio] negocios.csv]";
    for (const faq of SUPPORT_FAQS) {
      expect(replyToSupportQuestion(faq.question + attachment)).toBe(faq.answer);
    }
    expect(replyToSupportQuestion("código temporal" + attachment)).toBe(replyToSupportQuestion("código temporal"));
    expect(replyToSupportQuestion("hola" + attachment)).toBe(SUPPORT_FALLBACK_REPLY);
    expect(replyToSupportQuestion("hola [Archivo adjunto: exportar.csv]")).toBe(SUPPORT_FALLBACK_REPLY);
  });

  it("answers every quick-topic prompt with a non-fallback Necto answer", () => {
    for (const topic of SUPPORT_QUICK_TOPICS) {
      const reply = replyToSupportQuestion(topic.question);
      expect(reply).not.toBe(SUPPORT_FALLBACK_REPLY);
      expect(reply.length).toBeGreaterThan(30);
    }
  });

  it("answers exact FAQ questions with their exact knowledge-base answer", () => {
    for (const faq of SUPPORT_FAQS) {
      expect(replyToSupportQuestion(faq.question)).toBe(faq.answer);
    }
  });

  it("distinguishes optional owner details from WhatsApp setup after business creation", () => {
    const registration = replyToSupportQuestion("¿Necesito mi cédula para registrarme?");
    expect(replyToSupportQuestion("Cómo creo mi cuenta")).toBe(registration);
    expect(replyToSupportQuestion("Cómo crear una cuenta")).toBe(registration);
    expect(registration).toContain("sin documento ni teléfono personal");
    expect(registration).toContain("código de seis dígitos");
    expect(replyToSupportQuestion("¿Dónde agrego mi teléfono personal?")).toContain("Cuenta y seguridad");
    const whatsapp = replyToSupportQuestion("Como conecto WhatsApp a mi negocio");
    expect(replyToSupportQuestion("Cómo configuro WhatsApp en mi negocio")).toBe(whatsapp);
    expect(replyToSupportQuestion("Cómo configurar WhatsApp")).toBe(whatsapp);
    expect(whatsapp).toContain("Ahora no");
    expect(whatsapp).toContain("Configuración → Integraciones → WhatsApp");
    expect(whatsapp).toContain("Revisar invitación");
    expect(whatsapp).toContain("no se conecta a Meta ni envía mensajes reales");
    expect(whatsapp).toContain("números de los clientes");
    expect(replyToSupportQuestion("Cómo crear un negocio")).toContain("Conectar WhatsApp");
  });

  it("explains how to test WhatsApp notices per business", () => {
    for (const query of ["Cómo configuro las plantillas de WhatsApp", "Cómo pausar avisos de WhatsApp", "reconectar WhatsApp"]) {
      const reply = replyToSupportQuestion(query);
      expect(reply).toContain("Configuración → Integraciones → WhatsApp");
      expect(reply).toContain("activar o pausar cada aviso");
      expect(reply).toContain("historial del negocio");
      expect(reply).toContain("no envía mensajes reales");
    }
  });

  it("matches natural accent-free Spanish questions to the right FAQ", () => {
    expect(replyToSupportQuestion("Como funciona el login OTP del administrador?")).toContain("OTP");
    expect(replyToSupportQuestion("Necesito generar un codigo temporal de 10 minutos")).toContain(
      "10 minutos",
    );
    expect(replyToSupportQuestion("Quiero pausar o reanudar un negocio")).toContain("pausado");
    expect(replyToSupportQuestion("Como exportar la lista a CSV?")).toContain("Exportar CSV");
    const modules = replyToSupportQuestion("Que modulos ofrece Necto?");
    expect(modules).toContain("Turnos");
    expect(modules).toContain("Pedidos");
    expect(modules).not.toMatch(/reservas|agendamiento|inventario|referidos/i);
    expect(replyToSupportQuestion("Como edito la moneda y zona horaria de un negocio?")).toContain(
      "Editar configuración",
    );
  });

  it("returns the WhatsApp and email fallback for blank, greeting-only, or unmatched questions", () => {
    expect(replyToSupportQuestion("")).toBe(SUPPORT_FALLBACK_REPLY);
    expect(replyToSupportQuestion("   ")).toBe(SUPPORT_FALLBACK_REPLY);
    expect(replyToSupportQuestion("Hola, necesito ayuda")).toBe(SUPPORT_FALLBACK_REPLY);
    expect(replyToSupportQuestion("¿Cuál es el precio de un boleto aéreo a Marte?")).toBe(
      SUPPORT_FALLBACK_REPLY,
    );
    expect(SUPPORT_FALLBACK_REPLY).toContain("WhatsApp");
    expect(SUPPORT_FALLBACK_REPLY).toContain("soporte@necto.co");
  });
});
