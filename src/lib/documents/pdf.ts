import { PDFParse } from "pdf-parse";
import { AppError } from "@/lib/errors/app-error";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export function cleanFilename(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "document.pdf";
  const clean = base.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 120);
  return clean.toLowerCase().endsWith(".pdf") ? clean : `${clean || "document"}.pdf`;
}

export async function extractPdfText(buffer: Buffer) {
  if (buffer.length > MAX_PDF_BYTES) throw new AppError("VALIDATION", "PDF is too large (10 MB maximum)");
  if (buffer.length < 5 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") throw new AppError("VALIDATION", "File is not a PDF");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const text = result.text.replace(/\u0000/g, "").trim().slice(0, 100000);
    if (!text) throw new AppError("VALIDATION", "This PDF has no extractable text. OCR is not available in V0.1.");
    return text;
  } finally {
    await parser.destroy();
  }
}
