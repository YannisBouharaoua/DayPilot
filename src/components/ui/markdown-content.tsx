import { parseMarkdown, type Block, type Inline } from "@/lib/markdown/parse";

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

function renderBlock(block: Block, index: number) {
  switch (block.type) {
    case "heading": {
      const Tag = `h${block.level}` as const;
      return <Tag key={index}>{renderInline(block.children)}</Tag>;
    }
    case "paragraph": return <p key={index}>{renderInline(block.children)}</p>;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return <Tag key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</Tag>;
    }
    case "code": return <pre key={index}><code>{block.value}</code></pre>;
  }
}

/** Renders Markdown as React elements. Never uses innerHTML, so untrusted text stays text. */
export function MarkdownContent({ source, className = "" }: { source: string; className?: string }) {
  const blocks = parseMarkdown(source);
  return <div className={`markdown ${className}`}>{blocks.map(renderBlock)}</div>;
}
