import { z } from "zod";

export const prioritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
const isoDate = z.iso.datetime({ offset: true });

export const writeSchemas = {
  create_task: z.strictObject({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).optional(),
    dueAt: isoDate.optional(),
    priority: prioritySchema.optional(),
  }),
  create_email_draft: z.strictObject({
    to: z.email(),
    subject: z.string().trim().min(1).max(300),
    body: z.string().trim().min(1).max(20000),
  }),
  create_calendar_event: z.strictObject({
    title: z.string().trim().min(1).max(200),
    start: isoDate,
    end: isoDate,
    description: z.string().trim().max(5000).optional(),
  }).refine((value) => new Date(value.end) > new Date(value.start), "End must follow start"),
} as const;

export type WriteToolName = keyof typeof writeSchemas;
export type WriteArguments = {
  create_task: z.infer<typeof writeSchemas.create_task>;
  create_email_draft: z.infer<typeof writeSchemas.create_email_draft>;
  create_calendar_event: z.infer<typeof writeSchemas.create_calendar_event>;
};

export function parseWriteArguments(name: string, input: unknown): { name: WriteToolName; arguments: WriteArguments[WriteToolName] } {
  if (!(name in writeSchemas)) throw new Error(`Unsupported write tool: ${name}`);
  const tool = name as WriteToolName;
  // All schemas are strict and validation occurs before persistence or execution.
  const parsed = writeSchemas[tool].parse(input) as WriteArguments[WriteToolName];
  return { name: tool, arguments: parsed };
}
