import { z } from "zod";
import { writeSchemas } from "@/lib/actions/schemas";

const timestamp = z.iso.datetime({ offset: true });
export const readSchemas = {
  search_emails: z.strictObject({ query: z.string().trim().max(300).default(""), maxResults: z.number().int().min(1).max(30).default(20) }),
  read_email: z.strictObject({ messageId: z.string().min(1).max(200) }),
  get_calendar_events: z.strictObject({ start: timestamp, end: timestamp }),
  find_free_slots: z.strictObject({ start: timestamp, end: timestamp, durationMinutes: z.number().int().min(5).max(480) }),
  list_tasks: z.strictObject({}),
  read_document: z.strictObject({ documentId: z.string().min(1).max(200) }),
} as const;
export const toolSchemas = { ...readSchemas, ...writeSchemas };
export type ToolName = keyof typeof toolSchemas;
export const readToolNames = Object.keys(readSchemas) as (keyof typeof readSchemas)[];
