import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown, safeHref } from "./parse";

describe("markdown parser", () => {
  it("parses headings, bold, italic, lists, links and inline code", () => {
    const blocks = parseMarkdown([
      "### À traiter aujourd'hui",
      "**Objet :** Réunion *demain* avec `equipe`",
      "",
      "- premier point",
      "- second point",
      "",
      "1. étape une",
      "2. étape deux",
      "",
      "Voir [le calendrier](https://calendar.google.com).",
    ].join("\n"));
    expect(blocks[0]).toMatchObject({ type: "heading", level: 3 });
    expect(blocks[1]).toMatchObject({ type: "paragraph" });
    const paragraph = blocks[1] as { children: unknown[] };
    expect(paragraph.children).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "strong" }), expect.objectContaining({ type: "em" }), expect.objectContaining({ type: "code", value: "equipe" }),
    ]));
    expect(blocks[2]).toMatchObject({ type: "list", ordered: false });
    expect((blocks[2] as { items: unknown[] }).items).toHaveLength(2);
    expect(blocks[3]).toMatchObject({ type: "list", ordered: true });
    expect((blocks[4] as { children: Array<{ type: string; href?: string }> }).children.find((node) => node.type === "link")?.href).toBe("https://calendar.google.com/");
  });

  it("never produces raw HTML and drops unsafe link protocols", () => {
    const nodes = parseInline('<img src=x onerror=alert(1)> [click](javascript:alert(1)) [ok](mailto:a@b.co)');
    expect(nodes.find((node) => node.type === "link" && node.href.startsWith("javascript"))).toBeUndefined();
    expect(nodes.some((node) => node.type === "text" && node.value.includes("<img"))).toBe(true);
    expect(nodes.find((node) => node.type === "link")).toMatchObject({ href: "mailto:a@b.co" });
    expect(safeHref("data:text/html,hi")).toBeNull();
    expect(safeHref("vbscript:x")).toBeNull();
  });

  it("keeps fenced code verbatim and separates paragraphs on blank lines", () => {
    const blocks = parseMarkdown("para one\nstill one\n\npara two\n\n```\ncode **not bold**\n```");
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({ type: "paragraph" });
    expect(blocks[2]).toMatchObject({ type: "code", value: "code **not bold**" });
  });
});
