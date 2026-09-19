import type { z } from "zod";
import type { EmailIntent } from "./intent";
import { codexRuntime } from "./runtimes/codex";
import { codexUserRuntime } from "./runtimes/codex-user";

/**
 * The model behind IRO, behind one small interface. The chat, the brief and
 * the classifier only know this contract. Policy (approval-first, draft-first,
 * untrusted external content) lives outside the runtime, in the prompts and
 * the tool registry, so swapping runtimes never weakens it.
 *
 * Runtimes (AGENT_RUNTIME):
 *   codex-legacy — one Codex App Server bound to this machine's ~/.codex (single-user, the original behavior)
 *   codex-user   — one isolated Codex App Server per IRO user, owned by CodexAccountManager (default in development)
 */
export type AgentRuntimeEvent =
  | { type: "delta"; text: string }
  | { type: "tool"; name: string; phase: "started" | "completed" };

export type ThreadOptions = {
  userId: string;
  emailIntent: EmailIntent;
  /** Resume this thread when the runtime still has it; otherwise start a new one. */
  previousThreadId?: string | null;
  /** IRO conversation the thread belongs to (locking, observability). */
  conversationId?: string | null;
};

/** Who a turn runs for. Optional so the legacy runtime keeps its call sites unchanged. */
export type TurnContext = { userId?: string; conversationId?: string | null };

export interface AgentRuntime {
  readonly id: string;
  /** Opens (or resumes) a tool-enabled conversation thread for one user. Throws an AppError when the runtime cannot serve live requests. */
  openThread(options: ThreadOptions): Promise<{ threadId: string; model: string }>;
  /** Runs one agentic turn: the model may call IRO tools any number of times before answering. */
  runTurn(threadId: string, prompt: string, onEvent?: (event: AgentRuntimeEvent) => void, context?: TurnContext): Promise<{ text: string }>;
  /** One-shot structured output with no tools and no memory (classification). */
  structured<T>(prompt: string, schema: z.ZodType<T>, context?: TurnContext): Promise<T>;
}

export type RuntimeId = "codex-legacy" | "codex-user";
const aliases: Record<string, RuntimeId> = { codex: "codex-legacy", "codex-cli": "codex-legacy", "codex-legacy": "codex-legacy", "codex-user": "codex-user", "codex-app-server": "codex-user" };
const runtimes: Record<RuntimeId, () => AgentRuntime> = { "codex-legacy": codexRuntime, "codex-user": codexUserRuntime };

/**
 * Which runtime is configured. `AGENT_RUNTIME` wins; `DAYPILOT_AGENT` is honored for compatibility.
 * Local development defaults to the per-user runtime (validated in the Phase 2.5 dogfood); every
 * other environment stays on the legacy runtime until it opts in explicitly.
 */
export function defaultRuntimeId(env: Record<string, string | undefined> = process.env): RuntimeId {
  return env.NODE_ENV === "development" ? "codex-user" : "codex-legacy";
}
export function runtimeId(env: Record<string, string | undefined> = process.env): RuntimeId {
  const raw = env.AGENT_RUNTIME ?? env.DAYPILOT_AGENT ?? defaultRuntimeId(env);
  const id = aliases[raw];
  if (!id) throw new Error(`Unknown agent runtime "${raw}". Available: ${Object.keys(runtimes).join(", ")}`);
  return id;
}

/** One instance per runtime id: the per-user runtime keeps thread ownership in memory, so every caller must share it. */
const instances = (globalThis as unknown as { iroRuntimes?: Partial<Record<RuntimeId, AgentRuntime>> }).iroRuntimes ??= {};
(globalThis as unknown as { iroRuntimes: typeof instances }).iroRuntimes = instances;
export function agentRuntime(env: Record<string, string | undefined> = process.env): AgentRuntime {
  const id = runtimeId(env);
  return (instances[id] ??= runtimes[id]());
}
