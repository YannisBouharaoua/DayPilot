import { calendar as calendarApi, gmail as gmailApi, type gmail_v1 } from "./sdk";
import { authorizedGoogleClient } from "./oauth";
import type { ReadProvider, Email, CalendarEvent } from "@/lib/tools/registry";

function decodedBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  if (!payload) return "";
  if (payload.mimeType === "text/plain" && payload.body?.data) return Buffer.from(payload.body.data, "base64url").toString("utf8");
  for (const part of payload.parts ?? []) {
    const text = decodedBody(part);
    if (text) return text;
  }
  if (payload.body?.data) return Buffer.from(payload.body.data, "base64url").toString("utf8").replace(/<[^>]*>/g, " ");
  return "";
}

function toEmail(message: gmail_v1.Schema$Message): Email {
  const headers = message.payload?.headers ?? [];
  const header = (name: string) => headers.find((item) => item.name?.toLowerCase() === name)?.value ?? "";
  return {
    id: message.id ?? "",
    from: header("from"), subject: header("subject"),
    body: decodedBody(message.payload).replace(/\s+/g, " ").trim().slice(0, 20000),
    receivedAt: new Date(Number(message.internalDate ?? Date.now())).toISOString(),
  };
}

/** Gmail + Calendar reads for one user's connection. */
export const googleReader = (userId: string): ReadProvider => ({
  async searchEmails(query, maxResults) {
    const auth = await authorizedGoogleClient(userId);
    const gmail = gmailApi({ version: "v1", auth });
    const list = await gmail.users.messages.list({ userId: "me", q: query || "in:inbox newer_than:30d", maxResults });
    const messages = await Promise.all((list.data.messages ?? []).map((item) => gmail.users.messages.get({ userId: "me", id: item.id!, format: "full" })));
    return messages.map((item) => toEmail(item.data));
  },
  async readEmail(id) {
    const auth = await authorizedGoogleClient(userId);
    const gmail = gmailApi({ version: "v1", auth });
    const result = await gmail.users.messages.get({ userId: "me", id, format: "full" });
    return toEmail(result.data);
  },
  async getCalendarEvents(start, end) {
    const auth = await authorizedGoogleClient(userId);
    const calendar = calendarApi({ version: "v3", auth });
    const result = await calendar.events.list({ calendarId: "primary", timeMin: start, timeMax: end, singleEvents: true, orderBy: "startTime", maxResults: 100 });
    return (result.data.items ?? []).map((item): CalendarEvent => ({
      id: item.id ?? "", title: item.summary ?? "Busy",
      start: item.start?.dateTime ?? `${item.start?.date}T00:00:00Z`,
      end: item.end?.dateTime ?? `${item.end?.date}T00:00:00Z`,
    }));
  },
});
