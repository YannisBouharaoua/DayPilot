import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { DEFAULT_LOCALE, i18nFor, isLocale, localeFromAcceptLanguage, LOCALE_COOKIE, type Locale } from "./index";

/**
 * Which language to serve, in order of authority:
 *   1. the user's saved preference (User.locale) — what the Settings toggle writes;
 *   2. the locale cookie (set alongside the preference, so the very next render matches);
 *   3. Accept-Language, for API clients that never chose;
 *   4. French.
 */
export async function resolveLocale(userId: string): Promise<Locale> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { locale: true } }).catch(() => null);
  if (user && isLocale(user.locale)) return user.locale;
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(cookie)) return cookie;
  const accept = (await headers()).get("accept-language");
  return accept ? localeFromAcceptLanguage(accept) : DEFAULT_LOCALE;
}

export async function getI18n(userId: string) {
  return i18nFor(await resolveLocale(userId));
}

/** Persists the choice for the user and mirrors it in the cookie. */
export async function saveLocale(userId: string, locale: Locale) {
  await db.user.update({ where: { id: userId }, data: { locale } });
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
