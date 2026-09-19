import { apiRoute, ok, parseBody, parseQuery } from "@/lib/http/api";
import { approvalsQuery, prepareBody } from "@/lib/api/schemas";
import { listPending } from "@/lib/api/loaders";
import { actions } from "@/lib/actions/service";
import { writeSchemas } from "@/lib/actions/schemas";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";

/** Proposals, newest first, filtered by lifecycle bucket and paginated by cursor. */
export const GET = apiRoute(async ({ request, userId }) => {
  const query = parseQuery(request, approvalsQuery);
  const { items, nextCursor } = await listPending(userId, query);
  return ok(serialize(items), { nextCursor });
});

/**
 * Creates a proposal in the user's name (e.g. "Prepare action" from the
 * overview, or "Send email" from the chat). It lands in Approvals; nothing runs.
 */
export const POST = apiRoute(async ({ request, userId }) => {
  const body = await parseBody(request, prepareBody);
  const args = writeSchemas[body.toolName].parse(body.arguments);
  const action = await actions.propose(body.toolName, args, body.explanation, { requestedBy: "user", sourceRef: body.source ?? null, userId });
  return ok(serialize(action), { status: 201 });
});
