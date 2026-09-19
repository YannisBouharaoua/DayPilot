import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownContent } from "./markdown-content";

describe("MarkdownContent", () => {
  it("renders headings, emphasis and lists as elements", () => {
    const html = renderToStaticMarkup(<MarkdownContent source={"### À traiter aujourd'hui\n**Objet :** Réunion\n\n- un\n- deux"}/>);
    expect(html).toContain("<h3>À traiter aujourd&#x27;hui</h3>");
    expect(html).toContain("<strong>Objet :</strong>");
    expect(html).toContain("<ul><li>un</li><li>deux</li></ul>");
    expect(html).not.toContain("###");
    expect(html).not.toContain("**");
  });

  it("escapes HTML from untrusted text and refuses javascript links", () => {
    const html = renderToStaticMarkup(<MarkdownContent source={'<script>alert(1)</script> [x](javascript:alert(1))'}/>);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("javascript:");
  });

  it("adds rel=noopener to links", () => {
    const html = renderToStaticMarkup(<MarkdownContent source="[Docs](https://example.com)"/>);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });
});
