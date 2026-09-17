import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function GET() {
  const pdf = await readFile(join(process.cwd(), "output/pdf/demo-administrative-document.pdf"));
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=demo-administrative-document.pdf" } });
}
