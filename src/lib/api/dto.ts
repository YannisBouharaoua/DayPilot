import { z } from "zod";
import { actionStatuses } from "@/lib/actions/engine";
import { sourceReferenceSchema } from "@/lib/sources/reference";

/**
 * Response shapes of the public API, as Zod schemas so the OpenAPI document
 * and any generated client describe exactly what the routes return.
 * Dates are ISO-8601 strings; nullable fields are explicit.
 */
const iso = z.string().describe("ISO-8601 timestamp");
const priority = z.enum(["LOW", "MEDIUM", "HIGH"]);

export const errorEnvelope = z.object({
  error: z.object({
    code: z.enum(["VALIDATION", "UNAUTHORIZED", "NOT_FOUND", "INVALID_STATE", "CODEX_UNAVAILABLE", "CODEX_NOT_SIGNED_IN", "GOOGLE_DISCONNECTED", "GOOGLE_NOT_CONFIGURED", "GOOGLE_API", "POLICY", "INTERNAL"]),
    message: z.string(),
    retryable: z.boolean(),
    details: z.string().optional().describe("Technical detail, only outside production"),
  }),
});

export const pendingActionDto = z.object({
  id: z.string(), userId: z.string(),
  toolName: z.enum(["create_task", "create_email_draft", "send_email", "create_calendar_event", "update_calendar_event", "delete_calendar_event"]),
  arguments: z.string().describe("JSON-encoded, validated tool arguments"),
  explanation: z.string(), status: z.enum(actionStatuses), requestedBy: z.enum(["agent", "user"]),
  sourceRef: z.string().nullable().describe("JSON-encoded SourceReference"),
  createdAt: iso, decidedAt: iso.nullable(), executedAt: iso.nullable(), completedAt: iso.nullable(),
  error: z.string().nullable(), result: z.string().nullable().describe("JSON-encoded execution result"),
});

export const taskDto = z.object({
  id: z.string(), userId: z.string(), title: z.string(), description: z.string().nullable(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]), priority, dueAt: iso.nullable(),
  sourceType: z.string().nullable(), sourceId: z.string().nullable(), createdAt: iso, updatedAt: iso,
});

export const actionItemDto = z.object({
  id: z.string(), userId: z.string(), summary: z.string(), reason: z.string(), category: z.string(), action: z.string().nullable(),
  priority, deadline: iso.nullable(), sourceType: z.string(), sourceId: z.string(), requiresAction: z.boolean(), suggestedAction: z.string().nullable(),
  sourceTitle: z.string().nullable(), sourceFrom: z.string().nullable(), sourceAt: iso.nullable(), sourceUrl: z.string().nullable(), createdAt: iso,
});

export const briefItemDto = z.object({
  id: z.string(), section: z.enum(["attention", "today", "upcoming", "fyi"]), kind: z.enum(["source", "task", "event"]), category: z.string(),
  title: z.string(), summary: z.string(), source: sourceReferenceSchema, deadline: iso.nullable(), importance: priority, requiresAction: z.boolean(),
  suggestedAction: z.string().nullable(), prepare: z.object({ toolName: z.literal("create_task"), arguments: z.record(z.string(), z.unknown()) }).nullable(),
  proposalId: z.string().nullable(),
});
export const briefSectionDto = z.object({ id: z.enum(["attention", "today", "upcoming", "fyi"]), title: z.string(), subtitle: z.string(), items: z.array(briefItemDto) });

export const chatMessageDto = z.object({
  id: z.string(), role: z.enum(["user", "assistant"]), kind: z.enum(["message", "brief", "error", "pending"]), content: z.string().describe("Markdown"),
  meta: z.object({
    activity: z.array(z.string()).optional(), proposalIds: z.array(z.string()).optional(), model: z.string().optional(),
    sections: z.array(briefSectionDto).optional(), error: errorEnvelope.shape.error.omit({ message: true }).extend({ error: z.string() }).optional(),
  }),
  createdAt: iso,
});

export const conversationDto = z.object({ id: z.string(), title: z.string().nullable(), createdAt: iso, updatedAt: iso });

export const overviewDto = z.object({
  sections: z.array(briefSectionDto),
  kpis: z.object({ attention: z.number().int(), openTasks: z.number().int(), awaiting: z.number().int() }),
  lastBrief: chatMessageDto.nullable(),
  awaiting: z.array(pendingActionDto),
});

export const documentDto = z.object({ id: z.string(), filename: z.string(), createdAt: iso, excerpt: z.string() });
export const deviceDto = z.object({ id: z.string(), platform: z.enum(["ios", "android", "web"]), name: z.string().nullable(), createdAt: iso, updatedAt: iso });

const serviceStatus = z.object({ state: z.enum(["connected", "disconnected", "connecting", "error"]), detail: z.string().nullable(), error: z.string().nullable() });
export const statusDto = z.object({
  codex: serviceStatus.extend({ account: z.string().nullable(), model: z.string().nullable(), modelId: z.string().nullable() }),
  google: serviceStatus.extend({ email: z.string().nullable(), configured: z.boolean(), scopes: z.array(z.string()) }),
  gmail: serviceStatus, calendar: serviceStatus,
  runtime: z.object({ demo: z.boolean(), localMode: z.boolean(), environment: z.enum(["development", "production", "test"]), version: z.string() }),
  checkedAt: iso,
});

/** NDJSON events of a streamed chat turn. */
export const chatEventDto = z.discriminatedUnion("type", [
  z.object({ type: z.literal("user"), message: chatMessageDto }),
  z.object({ type: z.literal("activity"), label: z.string() }),
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("proposal"), action: pendingActionDto }),
  z.object({ type: z.literal("done"), message: chatMessageDto, proposals: z.array(pendingActionDto) }),
  z.object({ type: z.literal("error"), error: z.object({ error: z.string(), code: z.string(), retryable: z.boolean(), details: z.string().optional() }) }),
]);
