import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runDailyBrief } from "@/lib/analysis/brief";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
const bodySchema = z.strictObject({ prompt: z.string().trim().min(1).max(500).optional() });
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  try {
    const body = bodySchema.parse(await request.json());
    return NextResponse.json(await runDailyBrief(body.prompt));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Brief failed" }, { status: 400 });
  }
}
