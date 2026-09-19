import { apiRoute, ok } from "@/lib/http/api";
import { newConversation } from "@/lib/agent/chat";

export const runtime = "nodejs";
/** Starts a fresh conversation (and a fresh model thread on its first live turn). Older conversations are kept. */
export const POST = apiRoute(async ({ userId }) => {
  const conversation = await newConversation(userId);
  return ok({ id: conversation.id, createdAt: conversation.createdAt }, { status: 201 });
});
