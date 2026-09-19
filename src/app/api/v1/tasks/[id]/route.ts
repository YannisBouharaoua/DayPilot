import { db } from "@/lib/db";
import { apiRoute, ok, parseBody } from "@/lib/http/api";
import { taskPatch } from "@/lib/api/schemas";
import { AppError } from "@/lib/errors/app-error";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
export const PATCH = apiRoute<{ id: string }>(async ({ request, userId, params }) => {
  const { status } = await parseBody(request, taskPatch);
  const updated = await db.task.updateMany({ where: { id: params.id, userId }, data: { status } });
  if (updated.count === 0) throw new AppError("NOT_FOUND", "This task no longer exists");
  return ok(serialize(await db.task.findUnique({ where: { id: params.id } })));
});
