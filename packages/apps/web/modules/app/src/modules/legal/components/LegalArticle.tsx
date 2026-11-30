import { NectoLogo } from "@/brand/NectoLogo";
import type { LegalBlock, LegalDocument } from "../documents/legalDocuments";

function ContactText({ text }: { text: string }) {
  return text.split(/([\w.+-]+@[\w.-]+\.[a-z]{2,})/i).map((part, index) =>
    index % 2 === 1 ? <a key={index} href={`mailto:${part}`}>{part}</a> : part,
  );
}

function DocumentBlock({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case "p":
      return <p><ContactText text={block.text} /></p>;
    case "list":
      return <ul>{block.items.map((item) => <li key={item}><ContactText text={item} /></li>)}</ul>;
    case "definitions":
      return (
        <dl>
          {block.items.map(({ term, description }) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd><ContactText text={description} /></dd>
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
          {blocks.map((block, index) => <DocumentBlock key={index} block={block} />)}
        </section>
      ))}
    </article>
  );
}
