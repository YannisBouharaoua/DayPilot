import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/auth/user";
import { googleStatus } from "@/lib/status/connections";
import { isDemoMode } from "@/lib/runtime/mode";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const fresh = request.nextUrl.searchParams.get("fresh") === "1";
  const status = await googleStatus(await currentUserId(), { fresh });
  return NextResponse.json({ ...status, connected: status.google.state === "connected", demo: isDemoMode() });
}
