/**
 * Date helpers that always use the viewer's local timezone and real dates.
 *   formatWhen(tomorrow 9:00)  → "Tomorrow · 09:00"
 *   formatWhen(today 14:30)    → "Today · 14:30"
 *   formatWhen(Sep 24 18:00)   → "Sep 24 · 18:00"
 *
 * The bare functions speak English (legacy call sites and tests); UI code
 * uses `dateFormatter(...)` from the i18n context so labels follow the user's language.
 */
type DateInput = Date | string | number;

export type DateLabels = { today: string; tomorrow: string; yesterday: string; overdue: string };
export type DateLocale = { intl: string; labels: DateLabels };
const english: DateLocale = { intl: "en-US", labels: { today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday", overdue: "overdue" } };

function toDate(value: DateInput) { return value instanceof Date ? value : new Date(value); }

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function dayOffset(value: DateInput, now: Date = new Date()) {
  const target = startOfDay(toDate(value)).getTime();
  const today = startOfDay(now).getTime();
  return Math.round((target - today) / 86_400_000);
}

export function dayLabel(value: DateInput, now: Date = new Date(), locale: DateLocale = english) {
  const date = toDate(value);
  const offset = dayOffset(date, now);
  if (offset === 0) return locale.labels.today;
  if (offset === 1) return locale.labels.tomorrow;
  if (offset === -1) return locale.labels.yesterday;
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(locale.intl, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

/** Always 24-hour "HH:MM", whatever the locale: the app is a schedule, not prose. */
export function formatTime(value: DateInput) {
  return toDate(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function formatWhen(value: DateInput, now: Date = new Date(), locale: DateLocale = english) {
  return `${dayLabel(value, now, locale)} · ${formatTime(value)}`;
}

/** Date-only values (deadlines) are stored at UTC midnight; render them without timezone shift. */
export function formatDateOnly(value: DateInput, now: Date = new Date(), locale: DateLocale = english) {
  const date = toDate(value);
  const local = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const offset = dayOffset(local, now);
  if (offset === 0) return locale.labels.today;
  if (offset === 1) return locale.labels.tomorrow;
  if (offset < 0) return `${local.toLocaleDateString(locale.intl, { month: "short", day: "numeric" })} · ${locale.labels.overdue}`;
  return local.toLocaleDateString(locale.intl, { month: "short", day: "numeric", ...(local.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

export function isDateOnly(value: DateInput) {
  const date = toDate(value);
  return date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
}

/** Best-effort label for a deadline that may be date-only or a full timestamp. */
export function formatDeadline(value: DateInput, now: Date = new Date(), locale: DateLocale = english) {
  return isDateOnly(value) ? formatDateOnly(value, now, locale) : formatWhen(value, now, locale);
}

export function formatLongDate(value: DateInput = new Date(), locale: DateLocale = english) {
  return toDate(value).toLocaleDateString(locale.intl, { weekday: "long", month: "long", day: "numeric" });
}

export type DateFormatter = {
  when(value: DateInput): string;
  deadline(value: DateInput): string;
  longDate(value?: DateInput): string;
  day(value: DateInput): string;
};

/** Formatters bound to one language, handed out by the i18n context. */
export function dateFormatter(locale: DateLocale): DateFormatter {
  return {
    when: (value) => formatWhen(value, new Date(), locale),
    deadline: (value) => formatDeadline(value, new Date(), locale),
    longDate: (value = new Date()) => formatLongDate(value, locale),
    day: (value) => dayLabel(value, new Date(), locale),
  };
}
