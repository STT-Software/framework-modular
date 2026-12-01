import { Fragment } from "react";
import { Link } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import type { LegalBlock, LegalDocument } from "../documents/legalDocuments";
import { LEGAL_PATHS, type LegalDocumentId } from "../paths";

const CROSS_REFERENCE_MAP: Record<string, LegalDocumentId> = {
  "términos y condiciones": "terms",
  "política de privacidad": "privacy",
  "política de cookies": "cookies",
};

const RICH_LEGAL_PATTERN =
  /([\w.+-]+@[\w.-]+\.[a-z]{2,}|Términos y Condiciones|Política de Privacidad|Política de Cookies)/gi;

function RichLegalText({
  text,
  currentDocumentId,
  print,
}: {
  text: string;
  currentDocumentId: LegalDocumentId;
  print: boolean;
}) {
  return (
    <>
      {text.split(RICH_LEGAL_PATTERN).map((part, index) => {
        if (!part) return null;

        if (/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(part)) {
          return (
            <a key={index} href={`mailto:${part}`}>
              {part}
            </a>
          );
        }

        const targetId = CROSS_REFERENCE_MAP[part.toLowerCase()];
        if (targetId && targetId !== currentDocumentId && !print) {
          return (
            <Link key={index} to={LEGAL_PATHS[targetId]}>
              {part}
            </Link>
          );
        }

        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

function DocumentBlock({
  block,
  currentDocumentId,
  print,
}: {
  block: LegalBlock;
  currentDocumentId: LegalDocumentId;
  print: boolean;
}) {
  switch (block.kind) {
    case "p":
      return (
        <p>
          <RichLegalText text={block.text} currentDocumentId={currentDocumentId} print={print} />
        </p>
      );
    case "list":
      return (
        <ul>
          {block.items.map((item) => (
            <li key={item}>
              <RichLegalText text={item} currentDocumentId={currentDocumentId} print={print} />
            </li>
          ))}
        </ul>
      );
    case "definitions":
      return (
        <dl>
          {block.items.map(({ term, description }) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>
                <RichLegalText text={description} currentDocumentId={currentDocumentId} print={print} />
              </dd>
            </div>
          ))}
        </dl>
      );
  }
}

export function LegalArticle({ legalDocument, print = false }: { legalDocument: LegalDocument; print?: boolean }) {
  const SectionHeading = print ? "h3" : "h2";

  return (
    <article className="legal-article" aria-label={legalDocument.title}>
      {print && (
        <h2 className="legal-print-document-title">
          <span aria-hidden="true"><NectoLogo width={19} height={19} variant="mark" /></span>
          {legalDocument.title}
        </h2>
      )}
      <div className="legal-meta">
        <span className="legal-version">Versión {legalDocument.version}</span>
        <span>Vigencia: {legalDocument.effectiveDate}</span>
      </div>
      {legalDocument.sections.map(({ id, title, blocks }) => (
        <section key={id} id={print ? undefined : id}>
          <SectionHeading tabIndex={print ? undefined : -1}>{title}</SectionHeading>
          {blocks.map((block, index) => (
            <DocumentBlock
              key={index}
              block={block}
              currentDocumentId={legalDocument.id}
              print={print}
            />
          ))}
        </section>
      ))}
    </article>
  );
}
