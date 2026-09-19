/**
 * A deliberately small Markdown parser that produces a typed tree instead of
 * HTML. The renderer builds React elements from that tree, so no string is
 * ever injected as HTML and there is no XSS surface. Supported: h1–h3, bold,
 * italic, inline code, links (http/https/mailto only), paragraphs, bullet and
 * numbered lists, and fenced code blocks.
 */
export type Inline =
  | { type: "text"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: Inline[] };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "code"; value: string };

const safeProtocols = /^(https?:|mailto:)/i;

export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  if (!safeProtocols.test(trimmed)) return null;
  try { return new URL(trimmed).toString(); }
  catch { return null; }
}

export function parseInline(text: string): Inline[] {
  const nodes: Inline[] = [];
  let buffer = "";
  const flush = () => { if (buffer) { nodes.push({ type: "text", value: buffer }); buffer = ""; } };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    let match: RegExpMatchArray | null;
    if ((match = rest.match(/^`([^`]+)`/))) {
      flush(); nodes.push({ type: "code", value: match[1] }); i += match[0].length; continue;
    }
    if ((match = rest.match(/^\*\*(.+?)\*\*/)) || (match = rest.match(/^__(.+?)__/))) {
      flush(); nodes.push({ type: "strong", children: parseInline(match[1]) }); i += match[0].length; continue;
    }
    if ((match = rest.match(/^\*([^*\n]+?)\*/)) || (match = rest.match(/^_([^_\n]+?)_(?![a-zA-Z0-9])/))) {
      flush(); nodes.push({ type: "em", children: parseInline(match[1]) }); i += match[0].length; continue;
    }
    if ((match = rest.match(/^\[([^\]]+)\]\(([^)\s]+)\)/))) {
      flush();
      const href = safeHref(match[2]);
      const children = parseInline(match[1]);
      nodes.push(href ? { type: "link", href, children } : { type: "text", value: match[1] });
      i += match[0].length; continue;
    }
    if ((match = rest.match(/^<?(https?:\/\/[^\s<>)]+)>?/))) {
      flush();
      const href = safeHref(match[1]);
      nodes.push(href ? { type: "link", href, children: [{ type: "text", value: match[1] }] } : { type: "text", value: match[0] });
      i += match[0].length; continue;
    }
    buffer += text[i];
    i += 1;
  }
  flush();
  return nodes;
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let code: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length) { blocks.push({ type: "paragraph", children: parseInline(paragraph.join(" ")) }); paragraph = []; }
  };
  const flushList = () => {
    if (list) { blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) }); list = null; }
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (code) {
      if (/^\s*```/.test(line)) { blocks.push({ type: "code", value: code.join("\n") }); code = null; }
      else code.push(raw);
      continue;
    }
    if (/^\s*```/.test(line)) { flushParagraph(); flushList(); code = []; continue; }
    if (!line.trim()) { flushParagraph(); flushList(); continue; }
    const heading = line.match(/^(#{1,3})\s+(.+?)\s*#*$/);
    if (heading) {
      flushParagraph(); flushList();
      blocks.push({ type: "heading", level: heading[1].length as 1 | 2 | 3, children: parseInline(heading[2]) });
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = !!numbered;
      const content = (bullet ?? numbered)![1];
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push(content);
      continue;
    }
    if (list && /^\s{2,}\S/.test(raw)) { list.items[list.items.length - 1] += ` ${line.trim()}`; continue; }
    flushList();
    paragraph.push(line.trim());
  }
  if (code) blocks.push({ type: "code", value: code.join("\n") });
  flushParagraph();
  flushList();
  return blocks;
}
