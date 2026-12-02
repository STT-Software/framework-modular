export type MarkdownInlineNode =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string; external: boolean };

export type MarkdownBlockNode =
  | { type: "heading"; level: 2 | 3; inlines: MarkdownInlineNode[] }
  | { type: "paragraph"; inlines: MarkdownInlineNode[] }
  | { type: "ordered-list"; items: MarkdownInlineNode[][] }
  | { type: "unordered-list"; items: MarkdownInlineNode[][] }
  | { type: "callout"; tone: "tip" | "note"; title?: string; paragraphs: MarkdownInlineNode[][] }
  | { type: "divider" };

export interface ParsedMarkdownDocument {
  frontmatter: Record<string, string | string[]>;
  body: string;
  blocks: MarkdownBlockNode[];
}

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const INLINE_TOKEN_REGEX = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((?:[^()\s]+|\([^()\s]*\))+\))/g;

/**
 * Validates that a Markdown link destination is either a safe app-relative path,
 * hash anchor, mailto:, or http(s): URL. Rejects javascript: and data: URIs.
 */
export function sanitizeMarkdownHref(rawHref: string): { href: string; external: boolean } | null {
  const href = rawHref.trim();
  if (!href) return null;

  if (href.startsWith("/") || href.startsWith("#")) {
    return { href, external: false };
  }

  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
    return { href, external: true };
  }

  return null;
}

/** Parses inline Markdown formatting (**bold**, `code`, [label](href)) safely into AST nodes. */
export function parseInlineMarkdown(text: string): MarkdownInlineNode[] {
  const nodes: MarkdownInlineNode[] = [];
  let cursor = 0;

  for (const match of text.matchAll(INLINE_TOKEN_REGEX)) {
    const token = match[0];
    const start = match.index ?? 0;

    if (start > cursor) {
      nodes.push({ type: "text", value: text.slice(cursor, start) });
    }

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push({ type: "bold", value: token.slice(2, -2) });
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push({ type: "code", value: token.slice(1, -1) });
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((.+)\)$/.exec(token);
      if (linkMatch) {
        const safe = sanitizeMarkdownHref(linkMatch[2]);
        if (safe) {
          nodes.push({
            type: "link",
            label: linkMatch[1],
            href: safe.href,
            external: safe.external,
          });
        } else {
          nodes.push({ type: "text", value: linkMatch[1] });
        }
      }
    }

    cursor = start + token.length;
  }

  if (cursor < text.length) {
    nodes.push({ type: "text", value: text.slice(cursor) });
  }

  return nodes;
}

/** Parses simple YAML frontmatter key/value pairs and inline [a, b] or dashed lists. */
export function parseFrontmatter(raw: string): {
  frontmatter: Record<string, string | string[]>;
  body: string;
} {
  const match = FRONTMATTER_REGEX.exec(raw.trimStart());
  if (!match) {
    return { frontmatter: {}, body: raw.trim() };
  }

  const frontmatterLines = match[1].split(/\r?\n/);
  const frontmatter: Record<string, string | string[]> = {};
  let activeListKey: string | null = null;

  for (const line of frontmatterLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (activeListKey && trimmed.startsWith("- ")) {
      const current = frontmatter[activeListKey];
      const item = stripQuotes(trimmed.slice(2).trim());
      if (Array.isArray(current)) {
        current.push(item);
      }
      continue;
    }

    activeListKey = null;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    const rawValue = trimmed.slice(colonIdx + 1).trim();

    if (!rawValue) {
      frontmatter[key] = [];
      activeListKey = key;
    } else if (rawValue.startsWith("[") && rawValue.endsWith("]")) {
      const inner = rawValue.slice(1, -1).trim();
      frontmatter[key] = inner
        ? inner.split(",").map((part) => stripQuotes(part.trim())).filter(Boolean)
        : [];
    } else {
      frontmatter[key] = stripQuotes(rawValue);
    }
  }

  return { frontmatter, body: match[2].trim() };
}

function stripQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

/** Parses Markdown body text into a structured, safe block AST. */
export function parseMarkdownBlocks(body: string): MarkdownBlockNode[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line)) {
      blocks.push({ type: "divider" });
      i += 1;
      continue;
    }

    // Headings (## or ###)
    const headingMatch = /^(#{2,3})\s+(.+)$/.exec(line);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length as 2 | 3,
        inlines: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Callout / Blockquote (> [!TIP], > [!NOTE], or plain > text)
    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }

      let tone: "tip" | "note" = "note";
      let title: string | undefined;

      const first = quoteLines[0] ?? "";
      if (/^\[!TIP\]/i.test(first)) {
        tone = "tip";
        title = "Consejo";
        quoteLines.shift();
      } else if (/^\[!NOTE\]/i.test(first)) {
        tone = "note";
        title = "Ten en cuenta";
        quoteLines.shift();
      }

      const paragraphs = quoteLines
        .join("\n")
        .split(/\n{2,}/)
        .map((chunk) => chunk.replace(/\n/g, " ").trim())
        .filter(Boolean)
        .map((chunk) => parseInlineMarkdown(chunk));

      if (paragraphs.length > 0) {
        blocks.push({ type: "callout", tone, title, paragraphs });
      }
      continue;
    }

    // Ordered list (1. Item)
    if (/^\d+\.\s+/.test(line)) {
      const items: MarkdownInlineNode[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ordered-list", items });
      continue;
    }

    // Unordered list (- Item or * Item)
    if (/^[-*]\s+/.test(line)) {
      const items: MarkdownInlineNode[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdown(lines[i].trim().replace(/^[-*]\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "unordered-list", items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^#{2,3}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith(">") &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      inlines: parseInlineMarkdown(paraLines.join(" ")),
    });
  }

  return blocks;
}

/** Parses a complete Markdown file (YAML frontmatter + Markdown AST). */
export function parseMarkdownDocument(raw: string): ParsedMarkdownDocument {
  const { frontmatter, body } = parseFrontmatter(raw);
  const blocks = parseMarkdownBlocks(body);
  return { frontmatter, body, blocks };
}

/** Extracts clean plain text from Markdown blocks for search indexing. */
export function markdownBlocksToPlainText(blocks: readonly MarkdownBlockNode[]): string {
  const inlineToText = (inlines: readonly MarkdownInlineNode[]) =>
    inlines
      .map((node) => (node.type === "link" ? node.label : node.value))
      .join("");

  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
        case "paragraph":
          return inlineToText(block.inlines);
        case "ordered-list":
        case "unordered-list":
          return block.items.map(inlineToText).join(" ");
        case "callout":
          return block.paragraphs.map(inlineToText).join(" ");
        case "divider":
          return "";
      }
    })
    .filter(Boolean)
    .join(" ");
}
