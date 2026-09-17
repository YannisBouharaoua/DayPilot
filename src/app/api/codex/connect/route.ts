import { NextRequest, NextResponse } from "next/server";
import { codex } from "@/lib/codex/client";
import { z } from "zod";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  try {
    const { mode } = z.strictObject({ mode: z.enum(["browser", "device"]).default("browser") }).parse(await request.json());
    return NextResponse.json(mode === "device" ? await codex.startDeviceLogin() : await codex.startLogin());
  }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Codex login failed" }, { status: 400 }); }
}
