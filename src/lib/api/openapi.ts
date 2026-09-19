import { z, type ZodType } from "zod";
import { writeSchemas } from "@/lib/actions/schemas";
import * as dto from "./dto";
import * as req from "./schemas";

/**
 * The OpenAPI 3.1 description of /api/v1, assembled from the same Zod
 * schemas the routes validate with. Served at GET /api/v1/openapi.json;
 * generate clients from it rather than hand-writing request types.
 */
const json = (schema: ZodType) => z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" });

const envelope = (schema: ZodType, extra: Record<string, unknown> = {}) => ({ type: "object", required: ["data"], properties: { data: json(schema), ...extra } });
const paged = (schema: ZodType) => envelope(z.array(schema), { nextCursor: { type: ["string", "null"], description: "Pass as `cursor` to fetch the next page; null when exhausted" } });
const response = (description: string, schema: Record<string, unknown>, contentType = "application/json") => ({ description, content: { [contentType]: { schema } } });
const errorResponse = (description: string) => response(description, json(dto.errorEnvelope));
const body = (schema: ZodType, contentType = "application/json") => ({ required: true, content: { [contentType]: { schema: json(schema) } } });
const idParam = (name: string, description: string) => ({ name, in: "path", required: true, schema: { type: "string" }, description });
const errors = { 401: errorResponse("Missing or invalid credentials"), 404: errorResponse("Not found (or owned by someone else)") };

export function openApiDocument(baseUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "IRO API", version: "1.0.0",
      description: [
        "Personal operations agent: reads Gmail, Calendar, tasks and documents; every external write is a proposal that waits for the user's approval.",
        "",
        "**Authentication** — send `Authorization: Bearer <token>` (the value of `DAYPILOT_API_TOKEN` on the local build; a session token on hosted builds). The web app calling its own origin is authenticated by its session instead.",
        "",
        "**Envelopes** — success bodies are `{ data }` (lists add `nextCursor`); failures are `{ error: { code, message, retryable, details? } }`. Streams are `application/x-ndjson`, one JSON event per line.",
      ].join("\n"),
    },
    servers: [{ url: `${baseUrl}/api/v1` }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      schemas: {
        Error: json(dto.errorEnvelope), PendingAction: json(dto.pendingActionDto), Task: json(dto.taskDto), ActionItem: json(dto.actionItemDto),
        BriefSection: json(dto.briefSectionDto), ChatMessage: json(dto.chatMessageDto), Conversation: json(dto.conversationDto), Overview: json(dto.overviewDto),
        Document: json(dto.documentDto), Device: json(dto.deviceDto), Status: json(dto.statusDto), ChatEvent: json(dto.chatEventDto),
        ...Object.fromEntries(Object.entries(writeSchemas).map(([name, schema]) => [`Arguments_${name}`, json(schema)])),
      },
    },
    paths: {
      "/status": { get: { summary: "Connectivity and runtime status", tags: ["System"], parameters: [{ name: "fresh", in: "query", schema: { type: "string", enum: ["0", "1"] }, description: "1 bypasses the 60 s Google probe cache" }], responses: { 200: response("OK", envelope(dto.statusDto)), ...errors } } },
      "/overview": { get: { summary: "Today: sections by urgency, KPIs, awaiting proposals, last brief", tags: ["Overview"], responses: { 200: response("OK", envelope(dto.overviewDto)), ...errors } } },
      "/chat": { get: { summary: "Current conversation and messages", description: "A `pending` assistant message means an async turn is still running: poll again.", tags: ["Chat"], responses: { 200: response("OK", envelope(z.object({ conversation: dto.conversationDto, messages: z.array(dto.chatMessageDto), inFlight: z.boolean() }))), ...errors } } },
      "/chat/conversations": { post: { summary: "Start a new conversation", tags: ["Chat"], responses: { 201: response("Created", envelope(z.object({ id: z.string(), createdAt: z.string() }))), ...errors } } },
      "/chat/messages": { post: {
        summary: "Send a message (streamed or async)", tags: ["Chat"], requestBody: body(req.chatMessageBody),
        description: "`mode=stream` answers with NDJSON ChatEvents. `mode=async` returns 202 immediately with the stored user message and a `pending` assistant message that the server fills in; poll `GET /chat`. Asking for a daily brief (e.g. \"Run my daily brief\") runs the full brief pipeline.",
        responses: {
          200: response("Streamed turn", { $ref: "#/components/schemas/ChatEvent" }, "application/x-ndjson"),
          202: response("Async turn accepted", envelope(z.object({ conversationId: z.string(), userMessage: dto.chatMessageDto, pendingMessage: dto.chatMessageDto }))),
          400: errorResponse("Invalid body"), ...errors,
        },
      } },
      "/approvals": {
        get: { summary: "List proposals", tags: ["Approvals"], parameters: [
          { name: "status", in: "query", schema: { type: "string", enum: ["awaiting", "inflight", "history", "all"], default: "all" } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 200, default: 50 } },
          { name: "cursor", in: "query", schema: { type: "string" }, description: "`nextCursor` from the previous page" },
        ], responses: { 200: response("OK", paged(dto.pendingActionDto)), ...errors } },
        post: { summary: "Create a proposal in the user's name", description: "Lands in Approvals; nothing runs. `arguments` must match the tool's argument schema (see components).", tags: ["Approvals"], requestBody: body(req.prepareBody), responses: { 201: response("Created", envelope(dto.pendingActionDto)), 400: errorResponse("Invalid body"), ...errors } },
      },
      "/approvals/{id}": {
        get: { summary: "One proposal", tags: ["Approvals"], parameters: [idParam("id", "PendingAction id")], responses: { 200: response("OK", envelope(dto.pendingActionDto)), ...errors } },
        patch: { summary: "Edit the arguments of a proposal awaiting approval", tags: ["Approvals"], parameters: [idParam("id", "PendingAction id")], requestBody: { required: true, content: { "application/json": { schema: { oneOf: Object.keys(writeSchemas).map((name) => ({ $ref: `#/components/schemas/Arguments_${name}` })) } } } }, responses: { 200: response("OK", envelope(dto.pendingActionDto)), 409: errorResponse("Not awaiting approval"), ...errors } },
      },
      "/approvals/{id}/approve": { post: { summary: "Approve and execute", description: "The only way a write reaches Google. High-impact actions (send, delete) should be confirmed by the client first; the server executes immediately.", tags: ["Approvals"], parameters: [idParam("id", "PendingAction id")], responses: { 200: response("Executed (status COMPLETED or FAILED)", envelope(dto.pendingActionDto)), 409: errorResponse("Not awaiting approval"), ...errors } } },
      "/approvals/{id}/reject": { post: { summary: "Reject", tags: ["Approvals"], parameters: [idParam("id", "PendingAction id")], responses: { 200: response("OK", envelope(dto.pendingActionDto)), 409: errorResponse("Not awaiting approval"), ...errors } } },
      "/tasks": { get: { summary: "All tasks", tags: ["Tasks"], responses: { 200: response("OK", envelope(z.array(dto.taskDto))), ...errors } } },
      "/tasks/{id}": { patch: { summary: "Change a task's status", tags: ["Tasks"], parameters: [idParam("id", "Task id")], requestBody: body(req.taskPatch), responses: { 200: response("OK", envelope(dto.taskDto)), ...errors } } },
      "/inbox": { get: { summary: "Detected email items", tags: ["Sources"], responses: { 200: response("OK", envelope(z.array(dto.actionItemDto))), ...errors } } },
      "/inbox/scan": { post: { summary: "Scan Gmail and classify new messages", tags: ["Sources"], responses: { 200: response("Items after the scan", envelope(z.array(dto.actionItemDto))), 409: errorResponse("Google not connected / model not signed in"), ...errors } } },
      "/documents": {
        get: { summary: "Stored documents and their action items", tags: ["Sources"], responses: { 200: response("OK", envelope(z.object({ documents: z.array(dto.documentDto), items: z.array(dto.actionItemDto) }))), ...errors } },
        post: { summary: "Upload and analyze a PDF", tags: ["Sources"], requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary", description: "Text-based PDF, 10 MB max" } } } } } }, responses: { 201: response("Analyzed", envelope(z.object({ document: dto.documentDto, analysis: z.record(z.string(), z.unknown()), actionItem: dto.actionItemDto.nullable() }))), 400: errorResponse("Not a PDF / too large"), ...errors } },
      },
      "/chatgpt/status": { get: { summary: "This user's ChatGPT connection", description: "State, account email, plan and usage of the ChatGPT account connected to IRO for this user. Never a token.", tags: ["ChatGPT"], responses: { 200: response("OK", envelope(z.object({ state: z.enum(["connected", "disconnected", "connecting", "error"]), connection: z.enum(["disconnected", "pending", "connected", "disconnecting", "error"]).optional(), account: z.string().nullable(), planType: z.string().nullable().optional(), rateLimits: z.record(z.string(), z.unknown()).nullable().optional(), lastError: z.string().nullable().optional(), runtime: z.enum(["codex-legacy", "codex-user"]) }))), ...errors } } },
      "/chatgpt/connect": { post: { summary: "Start connecting ChatGPT (device code)", description: "Returns the page to open and the code to enter; the user must have enabled device-code authorization for Codex in ChatGPT. Poll /chatgpt/status until `state` is connected.", tags: ["ChatGPT"], responses: { 202: response("Login started", envelope(z.object({ verificationUrl: z.string(), userCode: z.string(), expiresAt: z.string() }))), ...errors } } },
      "/chatgpt/cancel": { post: { summary: "Cancel a pending ChatGPT connection", tags: ["ChatGPT"], responses: { 200: response("OK", envelope(z.object({ cancelled: z.boolean() }))), ...errors } } },
      "/chatgpt/disconnect": { post: { summary: "Disconnect ChatGPT", description: "Stops this user's assistant and deletes its stored ChatGPT credentials. Conversations are kept; the model's memory starts fresh after reconnecting.", tags: ["ChatGPT"], responses: { 200: response("Disconnected", envelope(z.object({ status: z.string() }))), ...errors } } },
      "/devices": {
        get: { summary: "Registered push devices", tags: ["Devices"], responses: { 200: response("OK", envelope(z.array(dto.deviceDto))), ...errors } },
        put: { summary: "Register or refresh a push token", tags: ["Devices"], requestBody: body(req.deviceBody), responses: { 200: response("OK", envelope(dto.deviceDto)), 400: errorResponse("Invalid body"), ...errors } },
      },
      "/devices/{token}": { delete: { summary: "Unregister a push token", tags: ["Devices"], parameters: [idParam("token", "URL-encoded push token")], responses: { 200: response("OK", envelope(z.object({ removed: z.number().int() }))), ...errors } } },
    },
  };
}
