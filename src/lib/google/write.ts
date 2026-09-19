import { calendar as calendarApi, gmail as gmailApi } from "./sdk";
import { db } from "@/lib/db";
import { authorizedGoogleClient } from "./oauth";
import { parseWriteArguments, type WriteArguments } from "@/lib/actions/schemas";
import type { StoredAction } from "@/lib/actions/engine";
import { AppError } from "@/lib/errors/app-error";

/**
 * The only code path that writes to Google. It refuses anything that is not
 * a stored action in EXECUTING state, i.e. one that the approval engine has
 * just claimed after an explicit user decision.
 */
export interface GoogleWriteDependencies {
  getAction(id: string): Promise<StoredAction | null>;
  createDraft(args: WriteArguments["create_email_draft"], userId: string): Promise<unknown>;
  sendEmail(args: WriteArguments["send_email"], userId: string): Promise<unknown>;
  createEvent(args: WriteArguments["create_calendar_event"], userId: string): Promise<unknown>;
  updateEvent(args: WriteArguments["update_calendar_event"], userId: string): Promise<unknown>;
  deleteEvent(args: WriteArguments["delete_calendar_event"], userId: string): Promise<unknown>;
}

export function makeApprovedGoogleWriter(deps: GoogleWriteDependencies) {
  return async (actionId: string) => {
    const action = await deps.getAction(actionId);
    if (!action || action.status !== "EXECUTING") {
      throw new AppError("POLICY", "Google write requires an approved, claimed PendingAction");
    }
    const validated = parseWriteArguments(action.toolName, JSON.parse(action.arguments));
    // The write runs against the connection of the user who owns the action, never a global one.
    switch (validated.name) {
      case "create_email_draft": return deps.createDraft(validated.arguments, action.userId);
      case "send_email": return deps.sendEmail(validated.arguments, action.userId);
      case "create_calendar_event": return deps.createEvent(validated.arguments, action.userId);
      case "update_calendar_event": return deps.updateEvent(validated.arguments, action.userId);
      case "delete_calendar_event": return deps.deleteEvent(validated.arguments, action.userId);
      default: throw new AppError("POLICY", "Unsupported Google write");
    }
  };
}

function encodeMessage({ to, subject, body }: { to: string; subject: string; body: string }) {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`;
  const normalizedBody = body.replace(/\r?\n/g, "\r\n");
  const mime = [`To: ${to}`, `Subject: ${encodedSubject}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", normalizedBody].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

function eventBody(args: Partial<WriteArguments["create_calendar_event"]>) {
  return {
    ...(args.title !== undefined ? { summary: args.title } : {}),
    ...(args.description !== undefined ? { description: args.description } : {}),
    ...(args.location !== undefined ? { location: args.location } : {}),
    ...(args.start !== undefined ? { start: { dateTime: args.start } } : {}),
    ...(args.end !== undefined ? { end: { dateTime: args.end } } : {}),
    ...(args.guests !== undefined ? { attendees: args.guests.map((email) => ({ email })) } : {}),
  };
}

export const executeApprovedGoogleWrite = makeApprovedGoogleWriter({
  getAction: (id) => db.pendingAction.findUnique({ where: { id } }) as Promise<StoredAction | null>,
  async createDraft(args, userId) {
    const gmail = gmailApi({ version: "v1", auth: await authorizedGoogleClient(userId) });
    const result = await gmail.users.drafts.create({ userId: "me", requestBody: { message: { raw: encodeMessage(args) } } });
    return { id: result.data.id, messageId: result.data.message?.id };
  },
  async sendEmail(args, userId) {
    const gmail = gmailApi({ version: "v1", auth: await authorizedGoogleClient(userId) });
    const result = await gmail.users.messages.send({ userId: "me", requestBody: { raw: encodeMessage(args) } });
    return { id: result.data.id, threadId: result.data.threadId };
  },
  async createEvent(args, userId) {
    const calendar = calendarApi({ version: "v3", auth: await authorizedGoogleClient(userId) });
    const result = await calendar.events.insert({ calendarId: "primary", sendUpdates: args.guests?.length ? "all" : "none", requestBody: eventBody(args) });
    return { id: result.data.id, htmlLink: result.data.htmlLink };
  },
  async updateEvent(args, userId) {
    const calendar = calendarApi({ version: "v3", auth: await authorizedGoogleClient(userId) });
    const { eventId, ...changes } = args;
    const result = await calendar.events.patch({ calendarId: "primary", eventId, requestBody: eventBody(changes) });
    return { id: result.data.id, htmlLink: result.data.htmlLink };
  },
  async deleteEvent(args, userId) {
    const calendar = calendarApi({ version: "v3", auth: await authorizedGoogleClient(userId) });
    await calendar.events.delete({ calendarId: "primary", eventId: args.eventId });
    return { id: args.eventId, deleted: true };
  },
});
