import {
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_EMAIL_SLA,
  SUPPORT_HOURS_LABEL,
  SUPPORT_WHATSAPP_SLA,
  SUPPORT_WHATSAPP_URL,
} from "@/brand/supportChannels";
import {
  markdownBlocksToPlainText,
  parseMarkdownDocument,
  type MarkdownBlockNode,
} from "../markdown/markdownParser";

export {
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_EMAIL_SLA,
  SUPPORT_HOURS_LABEL,
  SUPPORT_WHATSAPP_SLA,
  SUPPORT_WHATSAPP_URL,
};

export type HelpCategorySlug =
  | "gestion-de-cuenta"
  | "negocios-y-espacios"
  | "accesos-y-equipo"
  | "modulo-pedidos"
  | "modulo-turnos"
  | "legal-y-privacidad";

export type HelpCategoryIconName =
  | "account"
  | "business"
  | "access"
  | "orders"
  | "queues"
  | "legal";

export interface HelpCategoryInfo {
  slug: HelpCategorySlug;
  title: string;
  description: string;
  icon: HelpCategoryIconName;
  tint: "cream" | "cyan";
}

export interface HelpFaqArticle {
  id: string;
  categorySlug: HelpCategorySlug;
  group: string;
  order: number;
  question: string;
  excerpt: string;
  readTime: string;
  updatedAt: string;
  keywords: readonly string[];
  relatedIds: readonly string[];
  markdown: string;
  blocks: readonly MarkdownBlockNode[];
  plainText: string;
}

export interface HelpGuideStep {
  title: string;
  detail: string;
}

export interface HelpGuideTrack {
  id: "primeros-pasos" | "pedidos" | "turnos";
  title: string;
  badge: string;
  summary: string;
  duration: string;
  categorySlug: HelpCategorySlug;
  deepLinkLabel: string;
  steps: readonly HelpGuideStep[];
}

export const HELP_CATEGORIES: readonly HelpCategoryInfo[] = [
  {
    slug: "gestion-de-cuenta",
    title: "Gestión de cuenta",
    description: "Cómo registrarte, cuidar tu contraseña y cerrar tu cuenta cuando lo necesites.",
    icon: "account",
    tint: "cream",
  },
  {
    slug: "negocios-y-espacios",
    title: "Negocios y espacios",
    description: "Crea negocios, edita sus datos, pausa accesos o descarga tu listado en CSV.",
    icon: "business",
    tint: "cyan",
  },
  {
    slug: "accesos-y-equipo",
    title: "Accesos OTP y equipo",
    description: "Ingresa como administrador u operador con un código. Consulta cómo compartir un código temporal.",
    icon: "access",
    tint: "cream",
  },
  {
    slug: "modulo-pedidos",
    title: "Módulo de Pedidos",
    description: "Organiza tu catálogo, entregas, pagos, tiempos y equipo de pedidos.",
    icon: "orders",
    tint: "cyan",
  },
  {
    slug: "modulo-turnos",
    title: "Módulo de Turnos",
    description: "Crea filas de atención, define sus reglas y asigna operadores en sala.",
    icon: "queues",
    tint: "cream",
  },
  {
    slug: "legal-y-privacidad",
    title: "Legal y privacidad",
    description: "Términos de uso, derechos sobre tus datos personales y control de cookies.",
    icon: "legal",
    tint: "cyan",
  },
];

const VALID_CATEGORY_SLUGS = new Set<string>(HELP_CATEGORIES.map((c) => c.slug));

// Load all Markdown articles statically via Vite glob import (works identically in build, dev & Vitest)
const RAW_MARKDOWN_ARTICLES = import.meta.glob<string>("../content/articles/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

function readStringField(
  fm: Record<string, string | string[]>,
  key: string,
  fallback = "",
): string {
  const value = fm[key];
  return typeof value === "string" ? value : fallback;
}

function readListField(fm: Record<string, string | string[]>, key: string): string[] {
  const value = fm[key];
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    return value.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function buildArticlesFromMarkdown(): HelpFaqArticle[] {
  const articles: HelpFaqArticle[] = [];

  for (const [filePath, raw] of Object.entries(RAW_MARKDOWN_ARTICLES)) {
    const parsed = parseMarkdownDocument(raw);
    const fm = parsed.frontmatter;
    const category = readStringField(fm, "category");

    if (!VALID_CATEGORY_SLUGS.has(category)) {
      throw new Error(`Invalid help article category "${category}" in ${filePath}`);
    }

    const id = readStringField(fm, "id");
    const question = readStringField(fm, "title");
    const excerpt = readStringField(fm, "excerpt");
    const group = readStringField(fm, "group", "General");
    const orderRaw = Number(readStringField(fm, "order", "99"));

    if (!id || !question) {
      throw new Error(`Missing required frontmatter (id/title) in ${filePath}`);
    }

    articles.push({
      id,
      categorySlug: category as HelpCategorySlug,
      group,
      order: Number.isFinite(orderRaw) ? orderRaw : 99,
      question,
      excerpt,
      readTime: readStringField(fm, "readTime", "2 min"),
      updatedAt: readStringField(fm, "updatedAt", "2026-09-14"),
      keywords: readListField(fm, "keywords"),
      relatedIds: readListField(fm, "related"),
      markdown: parsed.body,
      blocks: parsed.blocks,
      plainText: markdownBlocksToPlainText(parsed.blocks),
    });
  }

  const categoryOrder = new Map(HELP_CATEGORIES.map((c, index) => [c.slug, index]));
  return articles.sort((a, b) => {
    const catDiff = (categoryOrder.get(a.categorySlug) ?? 99) - (categoryOrder.get(b.categorySlug) ?? 99);
    if (catDiff !== 0) return catDiff;
    if (a.order !== b.order) return a.order - b.order;
    return a.question.localeCompare(b.question, "es");
  });
}

export const HELP_ARTICLES: readonly HelpFaqArticle[] = buildArticlesFromMarkdown();

export const HELP_GUIDES: readonly HelpGuideTrack[] = [
  {
    id: "primeros-pasos",
    title: "Primeros pasos",
    badge: "Base",
    summary: "Crea tu negocio, elige los módulos y decide quién lo administrará.",
    duration: "3 min",
    categorySlug: "negocios-y-espacios",
    deepLinkLabel: "Ver artículos sobre Negocios",
    steps: [
      {
        title: "Crea tu negocio desde el workspace",
        detail:
          "En el directorio, pulsa Crear negocio. Completa el nombre y la categoría, y revisa la moneda y la zona horaria.",
      },
      {
        title: "Activa solo los módulos que usas",
        detail:
          "Elige Turnos, Pedidos o ambos para esa sede o marca. Puedes ajustarlos después desde la ficha del negocio.",
      },
      {
        title: "Elige al responsable",
        detail:
          "Selecciona Yo mismo para administrar el negocio o Asignar a otra persona para invitarla por correo. Pulsa Crear negocio.",
      },
      {
        title: "Decide si quieres probar WhatsApp",
        detail:
          "Si administras el negocio, elige «Conectar WhatsApp» para abrir la demostración o «Ahora no» para volver al directorio. Puedes retomarla en Configuración → Integraciones → WhatsApp. Si delegaste la administración, revisa la invitación en Equipo.",
      },
      {
        title: "Cambia de negocio o pausa cuando lo necesites",
        detail:
          "Usa el selector de negocios para pasar entre espacios y la ficha del negocio para pausar accesos o generar códigos temporales de 10 minutos.",
      },
    ],
  },
  {
    id: "pedidos",
    title: "Módulo de Pedidos",
    badge: "Operación",
    summary: "Configura las modalidades de entrega, la confirmación, los pagos, los tiempos y el equipo operativo.",
    duration: "4 min",
    categorySlug: "modulo-pedidos",
    deepLinkLabel: "Ver artículos sobre Pedidos",
    steps: [
      {
        title: "Define el perfil y las modalidades",
        detail:
          "Desde Mis módulos abre la configuración de Pedidos. Elige el perfil del negocio y habilita domicilio, retiro o consumo en el punto.",
      },
      {
        title: "Elige cómo confirmar los pedidos",
        detail:
          "En Confirmación de pedidos elige cómo se confirma una orden antes de pasar a preparación.",
      },
      {
        title: "Configura logística, pagos y tiempos (SLA)",
        detail:
          "Define las tarifas y los tiempos objetivo en Envíos y tiempos. En Pagos y políticas elige los medios de pago y las reglas de cancelación.",
      },
      {
        title: "Asigna operadores por etapa",
        detail:
          "Asigna confirmación, preparación o despacho según lo que atiende cada persona. Comprueba el resumen y guarda la configuración desde Revisión.",
      },
    ],
  },
  {
    id: "turnos",
    title: "Módulo de Turnos",
    badge: "Atención",
    summary: "Estructura filas, reglas de llamado y operadores para ordenar la atención en sala.",
    duration: "3 min",
    categorySlug: "modulo-turnos",
    deepLinkLabel: "Ver artículos sobre Turnos",
    steps: [
      {
        title: "Crea tus filas de atención",
        detail:
          "Abre Turnos desde Mis módulos. Revisa las filas propuestas o crea una con nombre, modo de atención y tiempo promedio.",
      },
      {
        title: "Define la numeración, la espera y la capacidad",
        detail:
          "En Reglas de turnos ajusta el prefijo, el reinicio diario, el tiempo para señalar urgencia y los umbrales de fila ocupada y llena.",
      },
      {
        title: "Asigna operadores a las filas",
        detail:
          "Agrega al operador con el correo que usará para entrar y vincúlalo a las filas que puede atender. Guarda la configuración desde Revisión.",
      },
    ],
  },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getHelpCategoryBySlug(slug: string | undefined): HelpCategoryInfo | undefined {
  if (!slug) return undefined;
  return HELP_CATEGORIES.find((cat) => cat.slug === slug);
}

export function getHelpArticleById(id: string | undefined): HelpFaqArticle | undefined {
  if (!id) return undefined;
  return HELP_ARTICLES.find((article) => article.id === id);
}

export function getArticlesByCategory(slug: HelpCategorySlug): HelpFaqArticle[] {
  return HELP_ARTICLES.filter((article) => article.categorySlug === slug);
}

export function getRelatedArticles(article: HelpFaqArticle): HelpFaqArticle[] {
  return article.relatedIds
    .map((id) => getHelpArticleById(id))
    .filter((item): item is HelpFaqArticle => Boolean(item));
}

export function groupArticlesBySection(
  articles: readonly HelpFaqArticle[],
): Array<{ group: string; items: HelpFaqArticle[] }> {
  const map = new Map<string, HelpFaqArticle[]>();
  for (const article of articles) {
    const existing = map.get(article.group);
    if (existing) {
      existing.push(article);
    } else {
      map.set(article.group, [article]);
    }
  }
  return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
}

export function searchHelpArticles(
  query: string,
  categorySlug: HelpCategorySlug | null = null,
): HelpFaqArticle[] {
  const normalizedQuery = normalizeText(query);
  const tokens = normalizedQuery.split(/[^a-z0-9]+/).filter((token) => token.length >= 2);

  const candidates = HELP_ARTICLES.filter((article) =>
    categorySlug ? article.categorySlug === categorySlug : true,
  );

  if (!normalizedQuery) {
    return candidates;
  }

  const scored: Array<{ article: HelpFaqArticle; score: number }> = [];

  for (const article of candidates) {
    const categoryTitle = getHelpCategoryBySlug(article.categorySlug)?.title ?? "";
    const titleNorm = normalizeText(article.question);
    const excerptNorm = normalizeText(article.excerpt);
    const keywordsNorm = normalizeText(article.keywords.join(" "));
    const bodyNorm = normalizeText(`${article.plainText} ${article.group} ${categoryTitle}`);
    const fullHaystack = `${titleNorm} ${excerptNorm} ${keywordsNorm} ${bodyNorm}`;

    const matches =
      fullHaystack.includes(normalizedQuery) ||
      (tokens.length > 0 && tokens.every((token) => fullHaystack.includes(token)));

    if (!matches) continue;

    let score = 1;
    if (titleNorm.includes(normalizedQuery)) score += 10;
    if (keywordsNorm.includes(normalizedQuery)) score += 6;
    if (excerptNorm.includes(normalizedQuery)) score += 4;
    for (const token of tokens) {
      if (titleNorm.includes(token)) score += 3;
      if (keywordsNorm.includes(token)) score += 2;
      if (excerptNorm.includes(token)) score += 1;
    }

    scored.push({ article, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.article);
}

export function searchHelpGuides(query: string): HelpGuideTrack[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return [];
  const tokens = normalizedQuery.split(/[^a-z0-9]+/).filter((token) => token.length >= 2);

  return HELP_GUIDES.filter((guide) => {
    const haystack = normalizeText(
      `${guide.title} ${guide.badge} ${guide.summary} ${guide.steps.map((s) => `${s.title} ${s.detail}`).join(" ")}`,
    );

    if (haystack.includes(normalizedQuery)) return true;
    if (tokens.length > 0) return tokens.every((token) => haystack.includes(token));
    return false;
  });
}

export interface HelpSearchResults {
  articles: HelpFaqArticle[];
  guides: HelpGuideTrack[];
  totalCount: number;
}

/** Searches across both Markdown articles and step-by-step guides simultaneously. */
export function searchHelpCatalog(query: string): HelpSearchResults {
  const articles = searchHelpArticles(query);
  const guides = searchHelpGuides(query);
  return { articles, guides, totalCount: articles.length + guides.length };
}
