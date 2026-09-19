import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { db } from "@/lib/db";
import { apiRoute, ok } from "@/lib/http/api";
import { listDocuments } from "@/lib/api/loaders";
import { classifyDocument } from "@/lib/analysis/classification";
import { saveAnalysis } from "@/lib/analysis/process";
import { cleanFilename, extractPdfText, MAX_PDF_BYTES } from "@/lib/documents/pdf";
import { isDemoMode } from "@/lib/runtime/mode";
import { AppError } from "@/lib/errors/app-error";
import { documentSource } from "@/lib/sources/reference";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";

export const GET = apiRoute(async ({ userId }) => ok(serialize(await listDocuments(userId))));

/** Multipart upload (`file`: a text-based PDF up to 10 MB). Extracts the text, classifies it, and returns the resulting action item if any. */
export const POST = apiRoute(async ({ request, userId }) => {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf") || file.type !== "application/pdf") throw new AppError("VALIDATION", "Upload a PDF file");
  if (file.size > MAX_PDF_BYTES) throw new AppError("VALIDATION", "PDF is too large (10 MB maximum)");
  const buffer = Buffer.from(await file.arrayBuffer());
  const extractedText = await extractPdfText(buffer);
  const id = randomUUID();
  const filename = cleanFilename(file.name);
  const dir = join(process.cwd(), "uploads", userId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${id}.pdf`), buffer, { flag: "wx" });
  const document = await db.document.create({ data: { id, userId, filename, extractedText } });
  const analysis = await classifyDocument(extractedText, document.createdAt, isDemoMode(), userId);
  const actionItem = await saveAnalysis(userId, "document", document.id, analysis, documentSource(document));
  return ok(serialize({ document: { id: document.id, filename, createdAt: document.createdAt, excerpt: extractedText.slice(0, 280) }, analysis, actionItem }), { status: 201 });
});
