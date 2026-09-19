import type { WriteToolName } from "./schemas";

export type RiskLevel = "low" | "medium" | "high";
export type ActionKind = "task" | "gmail" | "calendar";

export type ActionDefinition = {
  /** Stable, namespaced identifier shown to the user and in logs. */
  type: string;
  kind: ActionKind;
  /** Card heading. Deliberately unambiguous: "SEND EMAIL", never "Approve". */
  title: string;
  /** Primary button label describing exactly what approval does. */
  cta: string;
  /** Label shown on the primary button while the server executes the action. */
  busyLabel: string;
  /** Second confirmation for high-impact actions. Absent means approve runs immediately. */
  confirm: { title: string; cta: string } | null;
  risk: RiskLevel;
  /** True when execution touches a system outside IRO. */
  external: boolean;
  /** Short sentence used under the title. */
  effect: string;
  fields: readonly string[];
};

export const actionCatalog: Record<WriteToolName, ActionDefinition> = {
  create_task: {
    type: "task.create", kind: "task", title: "Create task", cta: "Create task", busyLabel: "Creating task…", confirm: null, risk: "low", external: false,
    effect: "Adds a task to your IRO list. Nothing leaves this computer.",
    fields: ["title", "description", "dueAt", "priority"],
  },
  create_email_draft: {
    type: "gmail.create_draft", kind: "gmail", title: "Create Gmail draft", cta: "Create draft", busyLabel: "Creating draft…", confirm: null, risk: "low", external: true,
    effect: "Saves a draft in your Gmail. Nothing is sent.",
    fields: ["to", "subject", "body"],
  },
  send_email: {
    type: "gmail.send_email", kind: "gmail", title: "Send email", cta: "Approve & send", busyLabel: "Sending…", confirm: { title: "Send this email?", cta: "Send email" }, risk: "high", external: true,
    effect: "Sends this message from your Gmail account immediately. This cannot be undone.",
    fields: ["to", "subject", "body"],
  },
  create_calendar_event: {
    type: "calendar.create_event", kind: "calendar", title: "Create event", cta: "Create event", busyLabel: "Creating event…", confirm: null, risk: "medium", external: true,
    effect: "Adds an event to your primary Google Calendar. Guests receive an invitation.",
    fields: ["title", "start", "end", "location", "guests", "description"],
  },
  update_calendar_event: {
    type: "calendar.update_event", kind: "calendar", title: "Update event", cta: "Update event", busyLabel: "Updating event…", confirm: null, risk: "medium", external: true,
    effect: "Changes an existing event in your Google Calendar.",
    fields: ["eventId", "title", "start", "end", "location", "description"],
  },
  delete_calendar_event: {
    type: "calendar.delete_event", kind: "calendar", title: "Delete event", cta: "Delete event", busyLabel: "Deleting event…", confirm: { title: "Delete this event?", cta: "Delete event" }, risk: "high", external: true,
    effect: "Removes an event from your Google Calendar. This cannot be undone.",
    fields: ["eventId", "title"],
  },
};

export const fieldLabels: Record<string, string> = {
  to: "To", subject: "Subject", body: "Message", title: "Title", description: "Description", start: "Start", end: "End",
  dueAt: "Due", priority: "Priority", location: "Location", guests: "Guests", eventId: "Event",
};

/** Short noun for links such as "Review draft →". */
export function actionNoun(toolName: string) {
  return ({ create_task: "task", create_email_draft: "draft", send_email: "email", create_calendar_event: "event", update_calendar_event: "event update", delete_calendar_event: "event deletion" } as Record<string, string>)[toolName] ?? "action";
}

export function describeAction(toolName: string): ActionDefinition {
  return actionCatalog[toolName as WriteToolName] ?? {
    type: toolName, kind: "task", title: toolName.replaceAll("_", " "), cta: "Approve", busyLabel: "Approving…", confirm: null, risk: "medium", external: true,
    effect: "Runs this action.", fields: [],
  };
}

export function isExternalWrite(toolName: string): boolean {
  return describeAction(toolName).external;
}
