import { db } from "@/lib/db";
import { apiRoute, ok } from "@/lib/http/api";

export const runtime = "nodejs";
/** Unregisters a push token (sign-out, app uninstall). Deleting an unknown token is a no-op. */
export const DELETE = apiRoute<{ token: string }>(async ({ userId, params }) => {
  const result = await db.device.deleteMany({ where: { token: decodeURIComponent(params.token), userId } });
  return ok({ removed: result.count });
});
