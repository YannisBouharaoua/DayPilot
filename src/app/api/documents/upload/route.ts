import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { classifyDocument } from "@/lib/analysis/classification";
import { saveAnalysis } from "@/lib/analysis/process";
import { cleanFilename, extractPdfText, MAX_PDF_BYTES } from "@/lib/documents/pdf";
import { isDemoMode } from "@/lib/tools/registry";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf") || file.type !== "application/pdf") {
      return NextResponse.json({ error: "Upload a PDF file" }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) return NextResponse.json({ error: "PDF is too large (10 MB maximum)" }, { status: 413 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const extractedText = await extractPdfText(buffer);
    const id = randomUUID();
    const filename = cleanFilename(file.name);
    const dir = join(process.cwd(), "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${id}.pdf`), buffer, { flag: "wx" });
    const document = await db.document.create({ data: { id, filename, extractedText } });
    const analysis = await classifyDocument(extractedText, document.createdAt, isDemoMode());
    const actionItem = await saveAnalysis("document", document.id, analysis);
    return NextResponse.json({ document, analysis, actionItem });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "PDF processing failed" }, { status: 400 });
  }
}
