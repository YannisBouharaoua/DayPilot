import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentConversation, listMessages, runChatTurn } from "@/lib/agent/chat";
import { currentUserId } from "@/lib/auth/user";
import { resolveLocale } from "@/lib/i18n/server";
import { errorPayload } from "@/lib/errors/app-error";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
const bodySchema = z.strictObject({ message: z.string().trim().min(1).max(2000) });

/** Current conversation with its messages. */
export async function GET() {
  return handle(async () => {
    const userId = await currentUserId();
    const conversation = await currentConversation(userId);
    return NextResponse.json({ conversation: { id: conversation.id, title: conversation.title, createdAt: conversation.createdAt }, messages: await listMessages(userId, conversation.id) });
  });
}

/**
 * One chat turn, streamed as newline-delimited JSON ChatEvents: the stored
 * user message, activity labels as tools run, text deltas, any proposals the
 * turn created, then `done` with the stored assistant message (or `error`).
 */
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  let body: z.infer<typeof bodySchema>;
  try { body = bodySchema.parse(await request.json()); }
  catch (error) { return NextResponse.json(errorPayload(error), { status: 400 }); }

  const userId = await currentUserId();
  const locale = await resolveLocale(userId);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (value: object) => controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      try { await runChatTurn(userId, body.message, send, { locale }); }
      catch (error) { send({ type: "error", error: errorPayload(error) }); }
      finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
