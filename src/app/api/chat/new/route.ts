import { NextRequest, NextResponse } from "next/server";
import { newConversation } from "@/lib/agent/chat";
import { currentUserId } from "@/lib/auth/user";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";

/** Starts a fresh conversation (and a fresh Codex thread on its first live turn). Older conversations are kept. */
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => {
    const conversation = await newConversation(await currentUserId());
    return NextResponse.json({ id: conversation.id });
  });
}
