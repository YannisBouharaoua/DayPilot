import { NextRequest, NextResponse } from "next/server";
import { actions } from "@/lib/actions/service";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
/** Approves and executes one action awaiting approval. The only way a write reaches Google. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => NextResponse.json(await actions.approve((await params).id, { userId: await currentUserId() })));
}
