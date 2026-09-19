import { z } from "zod";
import { sourceReferenceSchema } from "@/lib/sources/reference";

/** Request schemas of the public API. Shared by the route handlers and the OpenAPI document. */
export const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().min(1).optional(),
});

export const approvalsQuery = listQuery.extend({
  /** awaiting = PENDING_APPROVAL/PROPOSED, inflight = APPROVED/EXECUTING, history = COMPLETED/REJECTED/FAILED. */
  status: z.enum(["awaiting", "inflight", "history", "all"]).default("all"),
});

export const prepareBody = z.strictObject({
  // send_email is allowed here because the request comes from the user's own client, and the
  // resulting action still needs approval plus confirmation before anything is sent.
  toolName: z.enum(["create_task", "create_email_draft", "send_email", "create_calendar_event"]),
  arguments: z.unknown(),
  explanation: z.string().trim().min(1).max(2000),
  source: sourceReferenceSchema.nullable().optional(),
});

export const taskPatch = z.strictObject({ status: z.enum(["TODO", "IN_PROGRESS", "DONE"]) });

export const chatMessageBody = z.strictObject({
  message: z.string().trim().min(1).max(2000),
  /** `stream` (default) answers with NDJSON events; `async` returns 202 with the pending message to poll. */
  mode: z.enum(["stream", "async"]).default("stream"),
});

export const deviceBody = z.strictObject({
  platform: z.enum(["ios", "android", "web"]),
  token: z.string().trim().min(8).max(4096),
  name: z.string().trim().max(120).optional(),
});

export const statusQuery = z.object({ fresh: z.enum(["0", "1"]).default("0") });
