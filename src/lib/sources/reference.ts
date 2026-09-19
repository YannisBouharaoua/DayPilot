import { z } from "zod";

/**
 * A pointer back to the real thing IRO is talking about, so every
 * recommendation can answer "why are you telling me this?".
 */
export const sourceReferenceSchema = z.strictObject({
  type: z.enum(["gmail", "calendar", "document", "task", "pending_action"]),
  id: z.string().min(1).max(1024),
  title: z.string().max(500).nullable().optional(),
  from: z.string().max(500).nullable().optional(),
  at: z.iso.datetime({ offset: true }).nullable().optional(),
  url: z.url().nullable().optional(),
});
export type SourceReference = z.infer<typeof sourceReferenceSchema>;

export function gmailSource(email: { id: string; subject?: string; from?: string; receivedAt?: string }): SourceReference {
  return {
    type: "gmail", id: email.id, title: email.subject ?? null, from: email.from ?? null, at: email.receivedAt ?? null,
    url: email.id.startsWith("demo-") ? null : `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(email.id)}`,
  };
}

export function calendarSource(event: { id: string; title: string; start: string; htmlLink?: string | null }): SourceReference {
  return { type: "calendar", id: event.id, title: event.title, at: event.start, url: event.htmlLink ?? null };
}

export function documentSource(document: { id: string; filename: string; createdAt: Date | string }): SourceReference {
  const at = typeof document.createdAt === "string" ? document.createdAt : document.createdAt.toISOString();
  return { type: "document", id: document.id, title: document.filename, at };
}

/** Rebuilds a reference from the flattened columns stored on ActionItem. */
export function sourceFromItem(item: { sourceType: string; sourceId: string; sourceTitle?: string | null; sourceFrom?: string | null; sourceAt?: Date | string | null; sourceUrl?: string | null }): SourceReference {
  const type = item.sourceType === "email" ? "gmail" : item.sourceType === "document" ? "document" : "task";
  const at = item.sourceAt instanceof Date ? item.sourceAt.toISOString() : item.sourceAt ?? null;
  return { type, id: item.sourceId, title: item.sourceTitle ?? null, from: item.sourceFrom ?? null, at, url: item.sourceUrl ?? null };
}

export function parseSourceRef(json: string | null | undefined): SourceReference | null {
  if (!json) return null;
  try { return sourceReferenceSchema.parse(JSON.parse(json)); }
  catch { return null; }
}
