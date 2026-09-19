import { parseMarkdown, type Block, type Inline } from "@/lib/markdown/parse";
import { briefHeadings } from "@/lib/analysis/brief-phases";

const urgentHeadings = new Set(Object.values(briefHeadings).map((h) => h.attention.toLowerCase()));

function renderInline(nodes: Inline[]): React.ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text": return node.value;
      case "strong": return <strong key={index}>{renderInline(node.children)}</strong>;
      case "em": return <em key={index}>{renderInline(node.children)}</em>;
      case "code": return <code key={index}>{node.value}</code>;
      case "link": return <a key={index} href={node.href} target="_blank" rel="noopener noreferrer">{renderInline(node.children)}</a>;
    }
  });
}

function text(nodes: Inline[]): string {
  return nodes.map((node) => node.type === "text" || node.type === "code" ? node.value : text(node.children)).join("");
}

/**
 * A brief, rendered as a page of a logbook: section headings become small-caps
 * labels, and the list under "needs attention" gets filled markers so what
 * waits on the user is visible before reading a word. Never uses innerHTML.
 */
/** Pairs every block with whether it sits under the "needs attention" heading. Pure, computed before render. */
function annotate(blocks: Block[]): Array<{ block: Block; urgent: boolean }> {
  let urgent = false;
  return blocks.map((block) => {
    if (block.type === "heading") urgent = urgentHeadings.has(text(block.children).trim().toLowerCase());
    return { block, urgent };
  });
}

export function JournalContent({ source, className = "" }: { source: string; className?: string }) {
  const annotated = annotate(parseMarkdown(source));
  return <div className={`markdown journal ${className}`.trim()}>
    {annotated.map(({ block, urgent }, index) => {
      switch (block.type) {
        case "heading": return <h3 key={index}>{renderInline(block.children)}</h3>;
        case "paragraph": return <p key={index}>{renderInline(block.children)}</p>;
        case "list": {
          const Tag = block.ordered ? "ol" : "ul";
          return <Tag key={index} className={urgent ? "journal-urgent" : undefined}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</Tag>;
        }
        case "code": return <pre key={index}><code>{block.value}</code></pre>;
      }
    })}
  </div>;
}
