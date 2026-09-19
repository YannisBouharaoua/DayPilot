import { db } from "@/lib/db";
import { apiRoute, ok } from "@/lib/http/api";
import { actions } from "@/lib/actions/service";
import { AppError } from "@/lib/errors/app-error";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
type Params = { id: string };

export const GET = apiRoute<Params>(async ({ userId, params }) => {
  const action = await db.pendingAction.findFirst({ where: { id: params.id, userId } });
  if (!action) throw new AppError("NOT_FOUND", "This action no longer exists");
  return ok(serialize(action));
});

/** Replaces the arguments of an action still awaiting approval. The body is the full, validated argument object. */
export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  return ok(serialize(await actions.edit(params.id, await request.json(), { userId })));
});
