import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { classifyDocument } from "@/lib/analysis/classification";
import { saveAnalysis } from "@/lib/analysis/process";
import { cleanFilename, extractPdfText, MAX_PDF_BYTES } from "@/lib/documents/pdf";
import { isDemoMode } from "@/lib/tools/registry";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { AppError } from "@/lib/errors/app-error";
import { documentSource } from "@/lib/sources/reference";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf") || file.type !== "application/pdf") {
      throw new AppError("VALIDATION", "Upload a PDF file");
    }
    if (file.size > MAX_PDF_BYTES) throw new AppError("VALIDATION", "PDF is too large (10 MB maximum)");
    const buffer = Buffer.from(await file.arrayBuffer());
    const extractedText = await extractPdfText(buffer);
    const id = randomUUID();
    const filename = cleanFilename(file.name);
    const dir = join(process.cwd(), "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${id}.pdf`), buffer, { flag: "wx" });
    const userId = await currentUserId();
    const document = await db.document.create({ data: { id, userId, filename, extractedText } });
    const analysis = await classifyDocument(extractedText, document.createdAt, isDemoMode(), userId);
    const actionItem = await saveAnalysis(userId, "document", document.id, analysis, documentSource(document));
    return NextResponse.json({ document, analysis, actionItem });
  });
}
