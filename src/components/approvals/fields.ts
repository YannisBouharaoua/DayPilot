import { describeAction } from "@/lib/actions/catalog";
import type { DateFormatter } from "@/lib/format/dates";
import type { Dictionary } from "@/lib/i18n";

export type FieldValue = string | string[] | undefined;
export type Fields = Record<string, FieldValue>;

/** Fields rendered as a block of text rather than a single line. */
export const multiline = new Set(["body", "description"]);
/** Fields holding ISO timestamps, edited with a datetime-local input. */
export const datetime = new Set(["start", "end", "dueAt"]);

export function displayValue(key: string, value: FieldValue, format: DateFormatter) {
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return "—";
  if (Array.isArray(value)) return value.join(", ");
  if (datetime.has(key)) {
    const date = new Date(value);
    // dueAt is a date-only deadline: render it like Tasks does, without a timezone shift.
    return Number.isNaN(date.getTime()) ? value : key === "dueAt" ? format.deadline(date) : format.when(date);
  }
  return value;
}

export function parseFields(action: { arguments: string }): Fields {
  try { return JSON.parse(action.arguments) as Fields; } catch { return {}; }
}

/** The keys shown for an action: the catalog order when known, else whatever the arguments contain. */
export function fieldKeys(action: { toolName: string }, fields: Fields, includeEmpty = false) {
  const definition = describeAction(action.toolName);
  return definition.fields.length ? definition.fields.filter((key) => includeEmpty || fields[key] !== undefined) : Object.keys(fields);
}

export type SummaryRow = { label: string; value: string; multiline: boolean };

/** Every field, message body included, for the confirmation dialog: nothing is approved unseen. */
export function summaryRows(action: { toolName: string; arguments: string }, t: Dictionary, format: DateFormatter): SummaryRow[] {
  const fields = parseFields(action);
  return fieldKeys(action, fields).map((key) => ({ label: t.fields[key] ?? key, value: displayValue(key, fields[key], format), multiline: multiline.has(key) }));
}
