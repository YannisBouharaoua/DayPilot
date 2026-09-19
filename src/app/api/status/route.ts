import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/auth/user";
import { connectivityStatus } from "@/lib/status/connections";

export const runtime = "nodejs";
/** Unified connectivity + runtime status. Never includes tokens or secrets. */
export async function GET(request: NextRequest) {
  const fresh = request.nextUrl.searchParams.get("fresh") === "1";
  return NextResponse.json(await connectivityStatus(await currentUserId(), { fresh }));
}
