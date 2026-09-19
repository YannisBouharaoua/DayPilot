import { db } from "@/lib/db";
import { createApprovalEngine, type StoredAction } from "./engine";
import { prismaActionRepository } from "./repository";
import { parseWriteArguments } from "./schemas";
import { describeAction } from "./catalog";
import { executeApprovedGoogleWrite } from "@/lib/google/write";
import { isDemoMode } from "@/lib/runtime/mode";

/**
 * Executor invoked by the approval engine once an action has been claimed.
 * Local writes (tasks) always run. External writes run against Google in
 * live mode and are simulated in demo mode; either way they are only
 * reachable through `actions.approve`.
 */
async function executeApprovedWrite(action: StoredAction) {
  const parsed = parseWriteArguments(action.toolName, JSON.parse(action.arguments));
  if (parsed.name === "create_task") {
    const args = parsed.arguments;
    return db.task.create({ data: {
      userId: action.userId, title: args.title, description: args.description, dueAt: args.dueAt ? new Date(args.dueAt) : undefined,
      priority: args.priority ?? "MEDIUM", sourceType: "pending_action", sourceId: action.id,
    } });
  }
  if (isDemoMode()) return { demo: true, tool: parsed.name, type: describeAction(parsed.name).type, simulated: true };
  return executeApprovedGoogleWrite(action.id);
}

export const actions = createApprovalEngine(prismaActionRepository, executeApprovedWrite);

/** Exposed so tests can wire the real executor to an in-memory repository. */
export const executeApprovedWriteForTests = executeApprovedWrite;
