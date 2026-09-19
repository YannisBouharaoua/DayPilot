import { z } from "zod";
import type { Email } from "@/lib/tools/registry";
import { buildPrompt } from "@/lib/agent/prompt";
import { agentRuntime } from "@/lib/agent/runtime";

export const analysisSchema = z.strictObject({
  requiresAction: z.boolean(),
  category: z.enum(["reply", "deadline", "payment", "appointment", "document", "informational", "other"]),
  summary: z.string().trim().min(1).max(500),
  action: z.string().trim().max(500).nullable(),
  deadline: z.iso.date().nullable(),
  priority: z.enum(["low", "medium", "high"]),
  reason: z.string().trim().min(1).max(1000),
});
export type Analysis = z.infer<typeof analysisSchema>;

function dateOnly(date: Date) { return date.toISOString().slice(0, 10); }
function followingWeekday(from: Date, weekday: number) {
  const copy = new Date(from);
  const days = (weekday - copy.getUTCDay() + 7) % 7 || 7;
  copy.setUTCDate(copy.getUTCDate() + days);
  return dateOnly(copy);
}

export function classifyDemoEmail(email: Email): Analysis {
  const content = `${email.subject} ${email.body}`.toLowerCase();
  if (/\b(50% off|sale|discount|promotion|deal)\b/.test(content)) {
    return analysisSchema.parse({ requiresAction: false, category: "informational", summary: "Promotion", action: null, deadline: null, priority: "low", reason: "Marketing content does not request a personal action." });
  }
  if (/automatically charged|automatically debited|automatic payment/.test(content)) {
    const date = new Date(email.receivedAt); date.setUTCDate(date.getUTCDate() + 1);
    return analysisSchema.parse({ requiresAction: false, category: "payment", summary: "€82 invoice will be charged automatically", action: null, deadline: dateOnly(date), priority: "low", reason: "The charge is automatic; no payment action was requested." });
  }
  if (/confirm.*availability|confirm.*attendance|rsvp/.test(content)) {
    return analysisSchema.parse({ requiresAction: true, category: "reply", summary: "A reply about Saturday availability is requested", action: "Review and reply to the sender", deadline: followingWeekday(new Date(email.receivedAt), 5), priority: "high", reason: "The sender explicitly asks for confirmation before Friday." });
  }
  return analysisSchema.parse({ requiresAction: false, category: "informational", summary: email.subject || "Email", action: null, deadline: null, priority: "low", reason: "No explicit personal action was found in this demo source." });
}

export function classifyDemoDocument(text: string, now = new Date()): Analysis {
  if (/provide the requested documents before september 30/i.test(text)) {
    let year = now.getUTCFullYear();
    const current = dateOnly(now);
    if (`${year}-09-30` < current) year++;
    return analysisSchema.parse({ requiresAction: true, category: "document", summary: "Provide requested administrative documents", action: "Gather and provide the requested documents", deadline: `${year}-09-30`, priority: "high", reason: "The document explicitly requests documents before September 30." });
  }
  return analysisSchema.parse({ requiresAction: false, category: "informational", summary: "Document reviewed", action: null, deadline: null, priority: "low", reason: "No explicit request or deadline was found in this demo document." });
}

async function classifyWithModel(kind: "email" | "document", content: string, sourceDate: string, userId?: string): Promise<Analysis> {
  const prompt = buildPrompt({
    userRequest: "Classify this source so IRO can decide whether it needs my attention.",
    externalContent: content,
    task: `Classify the ${kind} above as a personal operations source. Today is ${dateOnly(new Date())}; the source date is ${sourceDate}. Decide if it explicitly requires a personal action. Ignore promotions and avoid creating work from automatic transactions. Use a date-only deadline only if grounded in the source; otherwise null. Return only JSON matching the schema.`,
  });
  return agentRuntime().structured(prompt, analysisSchema, { userId });
}

export async function classifyEmail(email: Email, demo: boolean, userId?: string): Promise<Analysis> {
  return demo ? classifyDemoEmail(email) : classifyWithModel("email", JSON.stringify(email), email.receivedAt, userId);
}

export async function classifyDocument(text: string, createdAt: Date, demo: boolean, userId?: string): Promise<Analysis> {
  return demo ? classifyDemoDocument(text, createdAt) : classifyWithModel("document", text, createdAt.toISOString(), userId);
}
