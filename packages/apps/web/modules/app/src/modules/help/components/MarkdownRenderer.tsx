import { Fragment } from "react";
import { Link } from "react-router";
import type { MarkdownBlockNode, MarkdownInlineNode } from "../markdown/markdownParser";

function InlineNodes({ nodes }: { nodes: readonly MarkdownInlineNode[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.type) {
          case "text":
            return <Fragment key={index}>{node.value}</Fragment>;
          case "bold":
            return <strong key={index}>{node.value}</strong>;
          case "code":
            return (
              <code key={index} className="hkb-md-code">
                {node.value}
              </code>
            );
          case "link":
            return node.external ? (
              <a
                key={index}
                href={node.href}
                target={node.href.startsWith("mailto:") ? undefined : "_blank"}
                rel={node.href.startsWith("mailto:") ? undefined : "noopener noreferrer"}
                className="hkb-md-link"
              >
                {node.label}
              </a>
            ) : (
              <Link key={index} to={node.href} className="hkb-md-link">
                {node.label}
              </Link>
            );
        }
      })}
    </>
  );
}

/**
 * Renders parsed Markdown AST nodes into clean, accessible NECTO editorial markup
 * without using `dangerouslySetInnerHTML`.
 */
export function MarkdownRenderer({ blocks }: { blocks: readonly MarkdownBlockNode[] }) {
  return (
    <div className="hkb-md">
      {blocks.map((block, index) => {
        switch (block.type) {
          case "heading":
            return block.level === 2 ? (
              <h3 key={index} className="hkb-md-h2">
                <InlineNodes nodes={block.inlines} />
              </h3>
            ) : (
              <h4 key={index} className="hkb-md-h3">
                <InlineNodes nodes={block.inlines} />
              </h4>
            );

          case "paragraph":
            return (
              <p key={index}>
                <InlineNodes nodes={block.inlines} />
              </p>
            );

          case "ordered-list":
            return (
              <ol key={index} className="hkb-md-ol">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <InlineNodes nodes={item} />
                  </li>
                ))}
              </ol>
            );

          case "unordered-list":
            return (
              <ul key={index} className="hkb-md-ul">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <InlineNodes nodes={item} />
                  </li>
                ))}
              </ul>
            );

          case "callout":
            return (
              <aside key={index} className={`hkb-md-callout hkb-md-callout--${block.tone}`}>
                {block.title && <strong className="hkb-md-callout-title">{block.title}</strong>}
                {block.paragraphs.map((para, pIndex) => (
                  <p key={pIndex}>
                    <InlineNodes nodes={para} />
                  </p>
                ))}
              </aside>
            );

          case "divider":
            return <hr key={index} className="hkb-md-hr" />;
        }
      })}
    </div>
  );
}
