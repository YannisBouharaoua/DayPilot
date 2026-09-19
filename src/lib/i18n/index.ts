import { fr, type Dictionary } from "./dictionaries/fr";
import { en } from "./dictionaries/en";
import { dateFormatter, type DateFormatter } from "@/lib/format/dates";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./types";

export { locales, isLocale, DEFAULT_LOCALE, LOCALE_COOKIE, type Locale } from "./types";
export type { Dictionary };

const dictionaries: Record<Locale, Dictionary> = { fr, en };

export function dictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** Everything a component needs to speak one language: strings, date formatting, and the locale itself. */
export type I18n = { locale: Locale; t: Dictionary; format: DateFormatter };

export function i18nFor(locale: Locale): I18n {
  const t = dictionary(locale);
  return { locale, t, format: dateFormatter({ intl: t.intl, labels: t.dates }) };
}

/** Picks the best supported locale from an Accept-Language header (API clients); falls back to the default. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  for (const part of (header ?? "").split(",")) {
    const tag = part.trim().split(";")[0]?.toLowerCase().split("-")[0];
    if (isLocale(tag)) return tag;
  }
  return DEFAULT_LOCALE;
}

/** Localized copy for a write tool: title, button labels, effect, outcome — the catalog keeps the logic (risk, confirm, fields). */
export function actionText(t: Dictionary, toolName: string) {
  const known = t.actions[toolName as keyof typeof t.actions & ("create_task" | "create_email_draft" | "send_email" | "create_calendar_event" | "update_calendar_event" | "delete_calendar_event")];
  if (known && typeof known === "object" && "cta" in known) return { ...known, confirmTitle: "confirmTitle" in known ? known.confirmTitle : undefined, confirmCta: "confirmCta" in known ? known.confirmCta : undefined };
  return { title: t.actions.unknown.title(toolName), cta: t.actions.unknown.cta, busy: t.actions.unknown.busy, effect: t.actions.unknown.effect, done: t.actions.unknown.done, confirmTitle: undefined, confirmCta: undefined };
}

/** What happened once an action completed, in the user's language. */
export function outcomeText(t: Dictionary, action: { toolName: string; status: string; result: string | null }) {
  if (action.status !== "COMPLETED") return null;
  const text = actionText(t, action.toolName);
  return action.result?.includes('"simulated":true') ? t.actions.simulated(text.title) : text.done;
}
