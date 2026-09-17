import { db } from "@/lib/db";
import { createApprovalEngine, type StoredAction } from "./engine";
import { prismaActionRepository } from "./repository";
import { parseWriteArguments } from "./schemas";
import { executeApprovedGoogleWrite } from "@/lib/google/write";

async function executeApprovedWrite(action: StoredAction) {
  const parsed = parseWriteArguments(action.toolName, JSON.parse(action.arguments));
  if (parsed.name === "create_task") {
    const args = parsed.arguments as { title: string; description?: string; dueAt?: string; priority?: "LOW" | "MEDIUM" | "HIGH" };
    return db.task.create({ data: {
      title: args.title, description: args.description, dueAt: args.dueAt ? new Date(args.dueAt) : undefined,
      priority: args.priority ?? "MEDIUM", sourceType: "pending_action", sourceId: action.id,
    } });
  }
  if (process.env.DAYPILOT_DEMO !== "false") return { demo: true, tool: parsed.name, simulated: true };
  return executeApprovedGoogleWrite(action.id);
}

export const actions = createApprovalEngine(prismaActionRepository, executeApprovedWrite);
