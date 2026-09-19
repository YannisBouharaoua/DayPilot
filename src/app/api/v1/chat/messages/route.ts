import { after } from "next/server";
import { apiRoute, ndjson, ok, parseBody } from "@/lib/http/api";
import { chatMessageBody } from "@/lib/api/schemas";
import { beginAsyncTurn, runChatTurn } from "@/lib/agent/chat";
import { resolveLocale } from "@/lib/i18n/server";

export const runtime = "nodejs";

/**
 * One chat turn.
 *   mode=stream (default): NDJSON events — `user`, `activity`, `delta`, `proposal`, then `done` or `error`.
 *   mode=async: 202 with the stored user message and a `pending` assistant message; the turn runs after
 *   the response and fills that message in. Poll `GET /api/v1/chat` until its kind is no longer `pending`.
 */
export const POST = apiRoute(async ({ request, userId }) => {
  const { message, mode } = await parseBody(request, chatMessageBody);
  const locale = await resolveLocale(userId);
  if (mode === "async") {
    const started = await beginAsyncTurn(userId, message);
    after(() => runChatTurn(userId, message, () => {}, { locale, resume: { userMessageId: started.userMessage.id, pendingMessageId: started.pendingMessage.id } }));
    return ok(started, { status: 202 });
  }
  return ndjson((emit) => runChatTurn(userId, message, emit, { locale }));
});
