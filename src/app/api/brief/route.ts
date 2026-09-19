import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { briefPhaseLabels, runDailyBrief, type BriefPhase } from "@/lib/analysis/brief";
import { errorPayload } from "@/lib/errors/app-error";
import { currentUserId } from "@/lib/auth/user";
import { resolveLocale } from "@/lib/i18n/server";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
const bodySchema = z.strictObject({ prompt: z.string().trim().min(1).max(500).optional() });

/**
 * Streams newline-delimited JSON: `{ phase, label }` progress events as each
 * real step starts, then `{ done: true, brief }` or `{ error }`. No fake
 * percentages; every event corresponds to work actually happening.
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
      try {
        const brief = await runDailyBrief(userId, body.prompt, (phase: BriefPhase) => send({ phase, label: briefPhaseLabels[phase] }), { locale });
        send({ done: true, brief });
      } catch (error) {
        send({ error: errorPayload(error) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
