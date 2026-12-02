import { describe, expect, it } from "vitest";
import {
  markdownBlocksToPlainText,
  parseFrontmatter,
  parseInlineMarkdown,
  parseMarkdownDocument,
  sanitizeMarkdownHref,
} from "./markdownParser";

describe("markdownParser · frontmatter, AST blocks and XSS safety", () => {
  it("parses YAML frontmatter with quoted values, inline arrays, and dashed lists", () => {
    const raw = `---
id: demo-article
category: "modulo-pedidos"
title: '¿Cómo funciona?'
keywords: [pedidos, catalogo, pagos]
related:
  - orders-setup
  - queue-rules
---

Contenido inicial.`;

    const { frontmatter, body } = parseFrontmatter(raw);
    expect(frontmatter.id).toBe("demo-article");
    expect(frontmatter.category).toBe("modulo-pedidos");
    expect(frontmatter.title).toBe("¿Cómo funciona?");
    expect(frontmatter.keywords).toEqual(["pedidos", "catalogo", "pagos"]);
    expect(frontmatter.related).toEqual(["orders-setup", "queue-rules"]);
    expect(body).toBe("Contenido inicial.");
  });

  it("parses headings, lists, callouts, dividers, and inline formatting", () => {
    const raw = `---
id: rich-doc
---

Introducción con **negrita**, \`código\` y [enlace interno](/ayuda).

## Pasos clave

1. Abre **Ajustes**.
2. Revisa el [sitio oficial](https://necto.co).

- Detalle uno
- Detalle dos

> [!TIP]
> Guarda los cambios antes de salir.

> [!NOTE]
> Este aviso es informativo.

---

Cierre final.`;

    const parsed = parseMarkdownDocument(raw);
    expect(parsed.blocks.map((block) => block.type)).toEqual([
      "paragraph",
      "heading",
      "ordered-list",
      "unordered-list",
      "callout",
      "callout",
      "divider",
      "paragraph",
    ]);

    const tipCallout = parsed.blocks[4];
    expect(tipCallout?.type).toBe("callout");
    if (tipCallout?.type === "callout") {
      expect(tipCallout.tone).toBe("tip");
      expect(tipCallout.title).toBe("Consejo");
    }

    const noteCallout = parsed.blocks[5];
    expect(noteCallout?.type).toBe("callout");
    if (noteCallout?.type === "callout") {
      expect(noteCallout.tone).toBe("note");
      expect(noteCallout.title).toBe("Ten en cuenta");
    }

    const plainText = markdownBlocksToPlainText(parsed.blocks);
    expect(plainText).toContain("Introducción con negrita, código y enlace interno.");
    expect(plainText).toContain("Guarda los cambios antes de salir.");
  });

  it("rejects dangerous URL schemes and degrades unsafe links to plain text", () => {
    expect(sanitizeMarkdownHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeMarkdownHref("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeMarkdownHref("vbscript:msgbox(1)")).toBeNull();

    expect(sanitizeMarkdownHref("/terminos")).toEqual({ href: "/terminos", external: false });
    expect(sanitizeMarkdownHref("#seccion")).toEqual({ href: "#seccion", external: false });
    expect(sanitizeMarkdownHref("https://necto.co")).toEqual({
      href: "https://necto.co",
      external: true,
    });
    expect(sanitizeMarkdownHref("mailto:soporte@necto.co")).toEqual({
      href: "mailto:soporte@necto.co",
      external: true,
    });

    const nodes = parseInlineMarkdown("Pulsa [aquí](javascript:alert(1)) para probar.");
    expect(nodes).toEqual([
      { type: "text", value: "Pulsa " },
      { type: "text", value: "aquí" },
      { type: "text", value: " para probar." },
    ]);
  });
});
