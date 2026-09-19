import { db } from "@/lib/db";
import { apiRoute, ok, parseBody } from "@/lib/http/api";
import { deviceBody } from "@/lib/api/schemas";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";

export const GET = apiRoute(async ({ userId }) => ok(serialize(await db.device.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, select: { id: true, platform: true, name: true, createdAt: true, updatedAt: true } }))));

/** Registers (or refreshes) a push token for this user. Idempotent per token; a token moving to another user is re-assigned. */
export const PUT = apiRoute(async ({ request, userId }) => {
  const body = await parseBody(request, deviceBody);
  const device = await db.device.upsert({
    where: { token: body.token },
    create: { userId, platform: body.platform, token: body.token, name: body.name },
    update: { userId, platform: body.platform, name: body.name },
    select: { id: true, platform: true, name: true, createdAt: true, updatedAt: true },
  });
  return ok(serialize(device));
});
