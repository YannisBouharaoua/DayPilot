import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { analysisSchema, classifyDemoDocument, classifyDemoEmail } from "./classification";
import { demoEmails } from "@/lib/demo/fixtures";
import { extractPdfText } from "@/lib/documents/pdf";

describe("structured source classification", () => {
  it("marks a requested reply with an explicit deadline as actionable", () => {
    const result = classifyDemoEmail({ ...demoEmails[0], receivedAt: "2026-09-17T09:00:00.000Z" });
    expect(result.requiresAction).toBe(true);
    expect(result.category).toBe("reply");
    expect(result.deadline).toBe("2026-09-18");
  });

  it("does not turn an automatic charge or newsletter into work", () => {
    const invoice = classifyDemoEmail({ ...demoEmails[1] });
    const promotion = classifyDemoEmail({ ...demoEmails[2] });
    expect(invoice.requiresAction).toBe(false);
    expect(invoice.category).toBe("payment");
    expect(promotion.requiresAction).toBe(false);
    expect(promotion.category).toBe("informational");
  });

  it("rejects malformed model output", () => {
    expect(() => analysisSchema.parse({ requiresAction: "yes" })).toThrow();
  });

  it("extracts and classifies the real demo PDF", async () => {
    const buffer = await readFile("output/pdf/demo-administrative-document.pdf");
    const text = await extractPdfText(buffer);
    expect(text).toContain("before September 30");
    const result = classifyDemoDocument(text, new Date("2026-09-18T00:00:00Z"));
    expect(result).toMatchObject({ requiresAction: true, deadline: "2026-09-30", category: "document" });
  });
});
