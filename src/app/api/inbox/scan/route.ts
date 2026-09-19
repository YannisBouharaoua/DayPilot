import { NextRequest, NextResponse } from "next/server";
import { scanInbox } from "@/lib/analysis/brief";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => NextResponse.json({ items: await scanInbox(await currentUserId()) }));
}
