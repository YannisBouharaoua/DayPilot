import { google } from "googleapis";
import { db } from "@/lib/db";
import { authorizedGoogleClient } from "./oauth";
import { parseWriteArguments } from "@/lib/actions/schemas";
import type { StoredAction } from "@/lib/actions/engine";

export interface GoogleWriteDependencies {
  getAction(id: string): Promise<StoredAction | null>;
  createDraft(args: { to: string; subject: string; body: string }): Promise<unknown>;
  createEvent(args: { title: string; start: string; end: string; description?: string }): Promise<unknown>;
}

export function makeApprovedGoogleWriter(deps: GoogleWriteDependencies) {
  return async (actionId: string) => {
    const action = await deps.getAction(actionId);
    if (!action || action.status !== "EXECUTING") throw new Error("Google write requires an approved, claimed PendingAction");
    const validated = parseWriteArguments(action.toolName, JSON.parse(action.arguments));
    if (validated.name === "create_email_draft") {
      return deps.createDraft(validated.arguments as { to: string; subject: string; body: string });
    }
    if (validated.name === "create_calendar_event") {
      return deps.createEvent(validated.arguments as { title: string; start: string; end: string; description?: string });
    }
    throw new Error("Unsupported Google write");
  };
}

function encodeDraft({ to, subject, body }: { to: string; subject: string; body: string }) {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`;
  const normalizedBody = body.replace(/\r?\n/g, "\r\n");
  const mime = [`To: ${to}`, `Subject: ${encodedSubject}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", normalizedBody].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

export const executeApprovedGoogleWrite = makeApprovedGoogleWriter({
  getAction: (id) => db.pendingAction.findUnique({ where: { id } }) as Promise<StoredAction | null>,
  async createDraft(args) {
    const auth = await authorizedGoogleClient();
    const gmail = google.gmail({ version: "v1", auth });
    const result = await gmail.users.drafts.create({ userId: "me", requestBody: { message: { raw: encodeDraft(args) } } });
    return { id: result.data.id, messageId: result.data.message?.id };
  },
  async createEvent(args) {
    const auth = await authorizedGoogleClient();
    const calendar = google.calendar({ version: "v3", auth });
    const result = await calendar.events.insert({ calendarId: "primary", requestBody: {
      summary: args.title, description: args.description,
      start: { dateTime: args.start }, end: { dateTime: args.end },
    } });
    return { id: result.data.id, htmlLink: result.data.htmlLink };
  },
});
