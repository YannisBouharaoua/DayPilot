import { db } from "@/lib/db";
import { demoCalendar, demoEmails } from "@/lib/demo/fixtures";
import { readSchemas } from "./schemas";
import { actions } from "@/lib/actions/service";
import { googleReader } from "@/lib/google/read";
import { isWriteTool, parseWriteArguments } from "@/lib/actions/schemas";
import { describeAction } from "@/lib/actions/catalog";
import { emailIntentFromEnv, type EmailIntent } from "@/lib/agent/intent";
import { isDemoMode } from "@/lib/runtime/mode";

export { isDemoMode } from "@/lib/runtime/mode";

export type Email = { id: string; from: string; subject: string; body: string; receivedAt: string };
export type CalendarEvent = { id: string; title: string; start: string; end: string; location?: string | null; htmlLink?: string | null };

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

function provider(userId: string): ReadProvider {
  return isDemoMode() ? demoProvider : googleReader(userId);
}

/** Who a tool call acts for. Every read is scoped to this user's connections and rows; every write is proposed in their name. */
export type ToolContext = { userId: string };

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

export type ProposalContext = { emailIntent: EmailIntent; userId: string };

/**
 * Turns a write tool call from the agent into a PendingAction. This is the
 * only thing a write tool can do: it never touches Google.
 *
 * Policy: if the agent asks to send an email while the user's request did
 * not explicitly authorize sending, the proposal is downgraded to a draft.
 */
export async function proposeWrite(name: string, input: unknown, context: ProposalContext) {
  if (!isWriteTool(name)) throw new Error(`Unknown write tool: ${name}`);
  let toolName = name;
  let note = "";
  if (name === "send_email" && context.emailIntent !== "send") {
    toolName = "create_email_draft";
    note = " The user did not explicitly ask to send, so this was proposed as a draft instead of an email send.";
  }
  const validated = parseWriteArguments(toolName, input);
  const definition = describeAction(validated.name);
  const action = await actions.propose(validated.name, validated.arguments, `Proposed by IRO (${definition.type}).${note}`, { requestedBy: "agent", userId: context.userId });
  return {
    pendingActionId: action.id,
    status: action.status,
    actionType: definition.type,
    downgradedFrom: toolName === name ? null : describeAction(name).type,
    message: `Proposal recorded as ${definition.type}. It will only run after the user approves it in IRO.${note}`,
  };
}

export async function dispatchTool(name: string, input: unknown, context: ToolContext) {
  const { userId } = context;
  switch (name) {
    case "search_emails": {
      const args = readSchemas.search_emails.parse(input);
      return provider(userId).searchEmails(args.query, args.maxResults);
    }
    case "read_email": {
      const args = readSchemas.read_email.parse(input);
      return provider(userId).readEmail(args.messageId);
    }
    case "get_calendar_events": {
      const args = readSchemas.get_calendar_events.parse(input);
      return provider(userId).getCalendarEvents(args.start, args.end);
    }
    case "find_free_slots": {
      const args = readSchemas.find_free_slots.parse(input);
      const events = await provider(userId).getCalendarEvents(args.start, args.end);
      return findFreeSlots(args.start, args.end, args.durationMinutes, events);
    }
    case "list_tasks": {
      readSchemas.list_tasks.parse(input);
      return db.task.findMany({ where: { userId }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 100 });
    }
    case "read_document": {
      const args = readSchemas.read_document.parse(input);
      return db.document.findFirst({ where: { id: args.documentId, userId } });
    }
    default:
      if (isWriteTool(name)) return proposeWrite(name, input, { emailIntent: emailIntentFromEnv(), userId });
      throw new Error(`Unknown tool: ${name}`);
  }
}
