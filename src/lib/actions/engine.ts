import { AppError } from "@/lib/errors/app-error";
import { LOCAL_USER_ID } from "@/lib/auth/user";
import { parseWriteArguments } from "./schemas";

/**
 * Lifecycle of a proposed write.
 *
 *   PROPOSED → PENDING_APPROVAL → APPROVED → EXECUTING → COMPLETED
 *   PENDING_APPROVAL → REJECTED
 *   EXECUTING → FAILED
 *
 * Transitions are conditional database updates, so two concurrent approvals
 * cannot both claim the same action.
 */
export const actionStatuses = ["PROPOSED", "PENDING_APPROVAL", "APPROVED", "EXECUTING", "COMPLETED", "REJECTED", "FAILED"] as const;
export type ActionStatus = (typeof actionStatuses)[number];

export const allowedTransitions: Record<ActionStatus, readonly ActionStatus[]> = {
  PROPOSED: ["PENDING_APPROVAL"],
  PENDING_APPROVAL: ["APPROVED", "REJECTED"],
  APPROVED: ["EXECUTING"],
  EXECUTING: ["COMPLETED", "FAILED"],
  COMPLETED: [],
  REJECTED: [],
  FAILED: [],
};

export function canTransition(from: ActionStatus, to: ActionStatus) {
  return allowedTransitions[from].includes(to);
}

export type RequestedBy = "agent" | "user";

export type StoredAction = {
  id: string;
  userId: string;
  toolName: string;
  arguments: string;
  explanation: string;
  status: ActionStatus;
  requestedBy: string;
  sourceRef: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  executedAt: Date | null;
  completedAt: Date | null;
  result: string | null;
  error: string | null;
};

export type TransitionDetails = { result?: string; error?: string; decidedAt?: Date; executedAt?: Date; completedAt?: Date };

export interface ActionRepository {
  create(input: { userId: string; toolName: string; arguments: string; explanation: string; requestedBy: RequestedBy; sourceRef: string | null; status: ActionStatus }): Promise<StoredAction>;
  get(id: string): Promise<StoredAction | null>;
  replaceArguments(id: string, expected: ActionStatus, argumentsJson: string): Promise<boolean>;
  transition(id: string, from: ActionStatus, to: ActionStatus, details?: TransitionDetails): Promise<boolean>;
}

export type ApprovedExecutor = (action: StoredAction) => Promise<unknown>;

export type ProposeOptions = { requestedBy?: RequestedBy; sourceRef?: object | null; userId?: string };
/** Who is deciding. When given, an action owned by someone else is reported as missing, never as forbidden. */
export type DecisionScope = { userId?: string };

export function createApprovalEngine(repository: ActionRepository, executor: ApprovedExecutor) {
  async function requireAction(id: string, scope: DecisionScope = {}) {
    const action = await repository.get(id);
    if (!action || (scope.userId !== undefined && action.userId !== scope.userId)) throw new AppError("NOT_FOUND", "This action no longer exists");
    return action;
  }

  async function move(id: string, from: ActionStatus, to: ActionStatus, details?: TransitionDetails) {
    if (!canTransition(from, to)) throw new AppError("INVALID_STATE", `Cannot move an action from ${from} to ${to}`);
    return repository.transition(id, from, to, details);
  }

  async function propose(toolName: string, input: unknown, explanation: string, options: ProposeOptions = {}) {
    const validated = parseWriteArguments(toolName, input);
    const reason = explanation.trim();
    if (!reason || reason.length > 2000) throw new AppError("VALIDATION", "A concise explanation is required");
    const created = await repository.create({
      userId: options.userId ?? LOCAL_USER_ID,
      toolName: validated.name, arguments: JSON.stringify(validated.arguments), explanation: reason,
      requestedBy: options.requestedBy ?? "agent", sourceRef: options.sourceRef ? JSON.stringify(options.sourceRef) : null,
      status: "PROPOSED",
    });
    await move(created.id, "PROPOSED", "PENDING_APPROVAL");
    return requireAction(created.id);
  }

  async function edit(id: string, input: unknown, scope: DecisionScope = {}) {
    const action = await requireAction(id, scope);
    const validated = parseWriteArguments(action.toolName, input);
    if (!(await repository.replaceArguments(id, "PENDING_APPROVAL", JSON.stringify(validated.arguments)))) {
      throw new AppError("INVALID_STATE", "Only actions awaiting approval can be edited");
    }
    return requireAction(id);
  }

  async function reject(id: string, scope: DecisionScope = {}) {
    await requireAction(id, scope);
    if (!(await move(id, "PENDING_APPROVAL", "REJECTED", { decidedAt: new Date() }))) {
      throw new AppError("INVALID_STATE", "Only actions awaiting approval can be rejected");
    }
    return requireAction(id);
  }

  async function executeApproved(id: string) {
    // Atomic claim: only one caller can move APPROVED → EXECUTING.
    if (!(await move(id, "APPROVED", "EXECUTING", { executedAt: new Date() }))) {
      throw new AppError("INVALID_STATE", "Action must be approved and unclaimed before execution");
    }
    const action = await requireAction(id);
    try {
      parseWriteArguments(action.toolName, JSON.parse(action.arguments));
      const result = await executor(action);
      await move(id, "EXECUTING", "COMPLETED", { result: JSON.stringify(result ?? null), completedAt: new Date() });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown execution error";
      await move(id, "EXECUTING", "FAILED", { error: message.slice(0, 2000), completedAt: new Date() });
    }
    return requireAction(id);
  }

  async function approve(id: string, scope: DecisionScope = {}) {
    await requireAction(id, scope);
    if (!(await move(id, "PENDING_APPROVAL", "APPROVED", { decidedAt: new Date() }))) {
      throw new AppError("INVALID_STATE", "Only actions awaiting approval can be approved");
    }
    return executeApproved(id);
  }

  return { propose, edit, reject, approve, executeApproved };
}

export { isExternalWrite } from "./catalog";
