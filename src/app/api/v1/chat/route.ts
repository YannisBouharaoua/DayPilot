import { apiRoute, ok } from "@/lib/http/api";
import { currentConversation, listMessages } from "@/lib/agent/chat";

export const runtime = "nodejs";
/** The current conversation and its messages. A `pending` assistant message means a turn is still running: poll again. */
export const GET = apiRoute(async ({ userId }) => {
  const conversation = await currentConversation(userId);
  const messages = await listMessages(userId, conversation.id);
  return ok({ conversation: { id: conversation.id, title: conversation.title, createdAt: conversation.createdAt, updatedAt: conversation.updatedAt }, messages, inFlight: messages.some((message) => message.kind === "pending") });
});
