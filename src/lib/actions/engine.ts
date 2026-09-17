import { parseWriteArguments, type WriteToolName } from "./schemas";

export type ActionStatus = "PENDING" | "APPROVED" | "EXECUTING" | "REJECTED" | "EXECUTED" | "FAILED";
export type StoredAction = {
  id: string;
  toolName: string;
  arguments: string;
  explanation: string;
  status: ActionStatus;
  result: string | null;
  error: string | null;
};

export interface ActionRepository {
  create(input: { toolName: string; arguments: string; explanation: string }): Promise<StoredAction>;
  get(id: string): Promise<StoredAction | null>;
  replaceArguments(id: string, expected: ActionStatus, argumentsJson: string): Promise<boolean>;
  transition(id: string, from: ActionStatus, to: ActionStatus, details?: { result?: string; error?: string; executedAt?: Date }): Promise<boolean>;
}

export type ApprovedExecutor = (action: StoredAction) => Promise<unknown>;

export function createApprovalEngine(repository: ActionRepository, executor: ApprovedExecutor) {
  async function requireAction(id: string) {
    const action = await repository.get(id);
    if (!action) throw new Error("Action not found");
    return action;
  }

  async function propose(toolName: string, input: unknown, explanation: string) {
    const validated = parseWriteArguments(toolName, input);
    const reason = explanation.trim();
    if (!reason || reason.length > 2000) throw new Error("A concise explanation is required");
    return repository.create({ toolName: validated.name, arguments: JSON.stringify(validated.arguments), explanation: reason });
  }

  async function edit(id: string, input: unknown) {
    const action = await requireAction(id);
    const validated = parseWriteArguments(action.toolName, input);
    if (!(await repository.replaceArguments(id, "PENDING", JSON.stringify(validated.arguments)))) {
      throw new Error("Only pending actions can be edited");
    }
    return requireAction(id);
  }

  async function reject(id: string) {
    if (!(await repository.transition(id, "PENDING", "REJECTED"))) {
      throw new Error("Only pending actions can be rejected");
    }
    return requireAction(id);
  }

  async function executeApproved(id: string) {
    // Atomic claim prevents duplicate external writes from concurrent approvals.
    if (!(await repository.transition(id, "APPROVED", "EXECUTING"))) {
      throw new Error("Action must be approved and unclaimed before execution");
    }
    const action = await requireAction(id);
    try {
      parseWriteArguments(action.toolName, JSON.parse(action.arguments));
      const result = await executor(action);
      await repository.transition(id, "EXECUTING", "EXECUTED", { result: JSON.stringify(result ?? null), executedAt: new Date() });
    } catch (error) {
      await repository.transition(id, "EXECUTING", "FAILED", { error: error instanceof Error ? error.message : "Unknown execution error" });
    }
    return requireAction(id);
  }

  async function approve(id: string) {
    if (!(await repository.transition(id, "PENDING", "APPROVED"))) {
      throw new Error("Only pending actions can be approved");
    }
    return executeApproved(id);
  }

  return { propose, edit, reject, approve, executeApproved };
}

export function isExternalWrite(name: string): name is WriteToolName {
  return name === "create_email_draft" || name === "create_calendar_event";
}
