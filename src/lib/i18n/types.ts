export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];
/** French first; English when the user chooses it. */
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "daypilot_locale";
export const isLocale = (value: unknown): value is Locale => typeof value === "string" && (locales as readonly string[]).includes(value);
