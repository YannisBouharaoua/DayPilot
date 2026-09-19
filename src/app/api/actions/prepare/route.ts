import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { actions } from "@/lib/actions/service";
import { writeSchemas } from "@/lib/actions/schemas";
import { sourceReferenceSchema } from "@/lib/sources/reference";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
const bodySchema = z.strictObject({
  // send_email is allowed here because the request comes from the user's own click, and the
  // resulting action still needs approval plus confirmation before anything is sent.
  toolName: z.enum(["create_task", "create_email_draft", "send_email", "create_calendar_event"]),
  arguments: z.unknown(),
  explanation: z.string().trim().min(1).max(2000),
  source: sourceReferenceSchema.nullable().optional(),
});

/**
 * "Prepare action" from the brief: the user asks IRO to turn a
 * recommendation into a proposal. It still lands in Approvals; nothing runs.
 */
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => {
    const body = bodySchema.parse(await request.json());
    const args = writeSchemas[body.toolName].parse(body.arguments);
    const action = await actions.propose(body.toolName, args, body.explanation, { requestedBy: "user", sourceRef: body.source ?? null, userId: await currentUserId() });
    return NextResponse.json(action);
  });
}
