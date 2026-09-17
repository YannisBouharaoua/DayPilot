import { db } from "@/lib/db";
import { demoCalendar, demoEmails } from "@/lib/demo/fixtures";
import { readSchemas } from "./schemas";
import { actions } from "@/lib/actions/service";
import { parseWriteArguments } from "@/lib/actions/schemas";

export type Email = { id: string; from: string; subject: string; body: string; receivedAt: string };
export type CalendarEvent = { id: string; title: string; start: string; end: string };

export const isDemoMode = () => process.env.DAYPILOT_DEMO !== "false";

export interface ReadProvider {
  searchEmails(query: string, maxResults: number): Promise<Email[]>;
  readEmail(id: string): Promise<Email | null>;
  getCalendarEvents(start: string, end: string): Promise<CalendarEvent[]>;
}

const demoProvider: ReadProvider = {
  async searchEmails(query, maxResults) {
    const needle = query.toLowerCase();
    return demoEmails.filter((email) => `${email.from} ${email.subject} ${email.body}`.toLowerCase().includes(needle)).slice(0, maxResults).map((email) => ({ ...email }));
  },
  async readEmail(id) { return demoEmails.find((email) => email.id === id) ?? null; },
  async getCalendarEvents(start, end) {
    return demoCalendar.filter((event) => new Date(event.start) < new Date(end) && new Date(event.end) > new Date(start)).map((event) => ({ ...event }));
  },
};

let liveProvider: ReadProvider | null = null;
export function setLiveReadProvider(provider: ReadProvider) { liveProvider = provider; }
function provider() {
  if (isDemoMode()) return demoProvider;
  if (!liveProvider) throw new Error("Google read provider is not configured");
  return liveProvider;
}

export function findFreeSlots(start: string, end: string, durationMinutes: number, events: CalendarEvent[]) {
  const from = new Date(start).getTime();
  const until = new Date(end).getTime();
  if (!(until > from)) throw new Error("End must follow start");
  const duration = durationMinutes * 60000;
  const sorted = events.map((event) => ({ start: new Date(event.start).getTime(), end: new Date(event.end).getTime() })).sort((a, b) => a.start - b.start);
  const slots: { start: string; end: string }[] = [];
  let cursor = from;
  for (const event of sorted) {
    while (cursor + duration <= Math.min(event.start, until)) {
      slots.push({ start: new Date(cursor).toISOString(), end: new Date(cursor + duration).toISOString() });
      cursor += duration;
    }
    cursor = Math.max(cursor, event.end);
    if (cursor >= until) break;
  }
  while (cursor + duration <= until) {
    slots.push({ start: new Date(cursor).toISOString(), end: new Date(cursor + duration).toISOString() });
    cursor += duration;
  }
  return slots.slice(0, 20);
}

export async function dispatchTool(name: string, input: unknown) {
  switch (name) {
    case "search_emails": {
      const args = readSchemas.search_emails.parse(input);
      return provider().searchEmails(args.query, args.maxResults);
    }
    case "read_email": {
      const args = readSchemas.read_email.parse(input);
      return provider().readEmail(args.messageId);
    }
    case "get_calendar_events": {
      const args = readSchemas.get_calendar_events.parse(input);
      return provider().getCalendarEvents(args.start, args.end);
    }
    case "find_free_slots": {
      const args = readSchemas.find_free_slots.parse(input);
      const events = await provider().getCalendarEvents(args.start, args.end);
      return findFreeSlots(args.start, args.end, args.durationMinutes, events);
    }
    case "list_tasks": {
      readSchemas.list_tasks.parse(input);
      return db.task.findMany({ orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }], take: 100 });
    }
    case "read_document": {
      const args = readSchemas.read_document.parse(input);
      return db.document.findUnique({ where: { id: args.documentId } });
    }
    case "create_task":
    case "create_email_draft":
    case "create_calendar_event": {
      const validated = parseWriteArguments(name, input);
      return actions.propose(validated.name, validated.arguments, `Proposed by DayPilot agent through ${name}`);
    }
    default: throw new Error(`Unknown tool: ${name}`);
  }
}
