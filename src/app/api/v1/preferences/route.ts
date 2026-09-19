import { z } from "zod";
import { db } from "@/lib/db";
import { apiRoute, ok, parseBody } from "@/lib/http/api";
import { locales } from "@/lib/i18n";
import { resolveLocale, saveLocale } from "@/lib/i18n/server";

export const runtime = "nodejs";
const body = z.strictObject({ locale: z.enum(locales).optional(), name: z.string().trim().max(60).optional() });

async function preferences(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  return { locale: await resolveLocale(userId), name: user?.name && user.name !== "Local owner" ? user.name : null };
}

/** The user's preferences: interface language and the first name IRO greets them with. */
export const GET = apiRoute(async ({ userId }) => ok(await preferences(userId)));

export const PUT = apiRoute(async ({ request, userId }) => {
  const { locale, name } = await parseBody(request, body);
  if (locale) await saveLocale(userId, locale);
  if (name !== undefined) await db.user.update({ where: { id: userId }, data: { name: name || null } });
  return ok(await preferences(userId));
});
