import { z } from "zod";

export const prioritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
const isoDate = z.iso.datetime({ offset: true });
const emailMessage = {
  to: z.email(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
};
const eventTimes = (value: { start: string; end: string }) => new Date(value.end) > new Date(value.start);

/**
 * Every write the agent can propose. Each schema is strict: unknown keys are
 * rejected before persistence and again before execution.
 *
 * `create_email_draft` and `send_email` are deliberately separate tools so
 * "prepare a reply" can never turn into "send a reply".
 */
export const writeSchemas = {
  create_task: z.strictObject({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).optional(),
    dueAt: isoDate.optional(),
    priority: prioritySchema.optional(),
  }),
  create_email_draft: z.strictObject(emailMessage),
  send_email: z.strictObject(emailMessage),
  create_calendar_event: z.strictObject({
    title: z.string().trim().min(1).max(200),
    start: isoDate,
    end: isoDate,
    description: z.string().trim().max(5000).optional(),
    location: z.string().trim().max(500).optional(),
    guests: z.array(z.email()).max(50).optional(),
  }).refine(eventTimes, "End must follow start"),
  update_calendar_event: z.strictObject({
    eventId: z.string().trim().min(1).max(1024),
    title: z.string().trim().min(1).max(200).optional(),
    start: isoDate.optional(),
    end: isoDate.optional(),
    description: z.string().trim().max(5000).optional(),
    location: z.string().trim().max(500).optional(),
  }).refine((value) => value.title !== undefined || value.start !== undefined || value.end !== undefined || value.description !== undefined || value.location !== undefined, "At least one field must change")
    .refine((value) => !(value.start && value.end) || eventTimes({ start: value.start, end: value.end }), "End must follow start"),
  delete_calendar_event: z.strictObject({
    eventId: z.string().trim().min(1).max(1024),
    title: z.string().trim().max(200).optional(),
  }),
} as const;

export type WriteToolName = keyof typeof writeSchemas;
export type WriteArguments = { [K in WriteToolName]: z.infer<(typeof writeSchemas)[K]> };
export type ValidatedWrite = { [K in WriteToolName]: { name: K; arguments: WriteArguments[K] } }[WriteToolName];

export const writeToolNames = Object.keys(writeSchemas) as WriteToolName[];
export function isWriteTool(name: string): name is WriteToolName {
  return (writeToolNames as string[]).includes(name);
}

export function parseWriteArguments(name: string, input: unknown): ValidatedWrite {
  if (!isWriteTool(name)) throw new Error(`Unsupported write tool: ${name}`);
  // Strict schema validation occurs before persistence and again before execution.
  return { name, arguments: writeSchemas[name].parse(input) } as ValidatedWrite;
}
