import { NextRequest, NextResponse } from "next/server";
import { scanInbox } from "@/lib/analysis/brief";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  try { return NextResponse.json({ items: await scanInbox() }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Inbox scan failed" }, { status: 400 }); }
}
