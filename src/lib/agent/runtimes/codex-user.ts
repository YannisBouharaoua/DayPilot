import { z } from "zod";
import { AppError } from "@/lib/errors/app-error";
import { daypilotMcpConfig } from "@/lib/codex/config";
import type { CodexEvent } from "@/lib/codex/client";
import { codexAccounts } from "@/lib/codex/manager";
import type { CodexAccountManager } from "@/lib/codex/account-manager";
import { withLock } from "../locks";
import { agentLog } from "@/lib/observability/agent-log";
import type { AgentRuntime, AgentRuntimeEvent, TurnContext } from "../runtime";
import type { EmailIntent } from "../intent";
import type { CodexClientLike } from "@/lib/codex/account-manager";

/** Codex App Server tool-call events, mapped to runtime events. Anything else (reasoning, plans) is ignored. */
function toolEvent(event: CodexEvent): AgentRuntimeEvent | null {
  if (event.method !== "item/started" && event.method !== "item/completed") return null;
  const item = event.params.item as Record<string, unknown> | undefined;
  if (!item || typeof item.type !== "string" || !/tool|mcp|command/i.test(item.type)) return null;
  const raw = [item.tool, item.name, item.toolName].find((value): value is string => typeof value === "string") ?? "";
  const name = raw.split(/[./:]/).pop() ?? raw;
  return { type: "tool", name, phase: event.method === "item/started" ? "started" : "completed" };
}

function translate(error: unknown): unknown {
  const message = error instanceof Error ? error.message : String(error);
  if (/usage limit|rate limit|credits/i.test(message)) return new AppError("CODEX_UNAVAILABLE", "Your ChatGPT usage limit is reached. Try again later or add credits in ChatGPT.", { details: message, retryable: false });
  if (/not signed in|unauthorized|401/i.test(message)) return new AppError("CODEX_NOT_SIGNED_IN", "Connect ChatGPT in Settings to continue", { details: message });
  if (/timed out/i.test(message)) return new AppError("CODEX_UNAVAILABLE", "IRO took too long to answer. Please try again.", { details: message, retryable: true });
  return error;
}

/**
 * Per-user runtime: every call resolves the user's own Codex App Server
 * through the account manager. A thread remembers which user opened it, so
 * `runTurn` can find the right process even when the caller passes no context.
 */
type ThreadInfo = { userId: string; emailIntent: EmailIntent; loadedOn: unknown };

export function codexUserRuntime(manager: CodexAccountManager = codexAccounts()): AgentRuntime {
  /** Which user owns each thread, and which process instance last loaded it (a respawned process must resume it first). */
  const threads = new Map<string, ThreadInfo>();
  const threadOwners = { get: (id: string) => threads.get(id)?.userId };

  /** Codex only serves turns on threads loaded in the current process: after an eviction/crash, resume before the turn. */
  async function ensureLoaded(client: CodexClientLike, threadId: string, info: ThreadInfo, userId: string) {
    if (info.loadedOn === client) return;
    await client.resumeThread(threadId, daypilotMcpConfig({ emailIntent: info.emailIntent, userId }));
    info.loadedOn = client;
  }

  async function connected(userId: string) {
    const { client, home } = await manager.acquire(userId);
    if (!(await manager.isConnected(userId))) throw new AppError("CODEX_NOT_SIGNED_IN", "Connect ChatGPT in Settings to continue", { retryable: false });
    return { client, home };
  }

  return {
    id: "codex-user",
    async openThread({ userId, emailIntent, previousThreadId }) {
      const { client } = await connected(userId);
      const model = await client.preferredModel().catch(() => null);
      const config = daypilotMcpConfig({ emailIntent, userId });
      let threadId: string;
      try { threadId = previousThreadId ? await client.resumeThread(previousThreadId, config) : await client.startThread({ model, config }); }
      catch { threadId = await client.startThread({ model, config }); }
      threads.set(threadId, { userId, emailIntent, loadedOn: client });
      return { threadId, model: model ?? "Codex default" };
    },
    async runTurn(threadId, prompt, onEvent, context?: TurnContext) {
      const owner = threadOwners.get(threadId);
      const userId = context?.userId ?? owner;
      if (!userId) throw new AppError("INTERNAL", "Unknown thread owner");
      // Defense in depth: a thread opened for one user is never run for another, whatever the caller claims.
      if (owner && owner !== userId) throw new AppError("NOT_FOUND", "This conversation is not available");
      const { client, home } = await connected(userId);
      return withLock(threadId, async () => {
        const startedAt = Date.now();
        const tools: string[] = [];
        agentLog("turn.start", { userHash: home.hash, conversationId: context?.conversationId ?? null, threadId, runtime: "codex-user" });
        try {
          const info = threads.get(threadId) ?? { userId, emailIntent: "draft" as EmailIntent, loadedOn: null };
          threads.set(threadId, info);
          await ensureLoaded(client, threadId, info, userId);
          const result = await client.runTurn(threadId, prompt, (event) => {
            if (!onEvent) return;
            if (event.method === "item/agentMessage/delta" && typeof event.params.delta === "string") { onEvent({ type: "delta", text: event.params.delta }); return; }
            const tool = toolEvent(event);
            if (tool) { if (tool.type === "tool" && tool.phase === "started") tools.push(tool.name); onEvent(tool); }
          });
          const limits = (await manager.status(userId)).rateLimits;
          agentLog("turn.end", { userHash: home.hash, conversationId: context?.conversationId ?? null, threadId, runtime: "codex-user", durationMs: Date.now() - startedAt, toolCalls: tools.length, tools, outcome: "completed", rateLimitPercent: limits?.primary?.usedPercent ?? null });
          return { text: result.text };
        } catch (error) {
          const translated = translate(error);
          const message = error instanceof Error ? error.message : String(error);
          agentLog("turn.end", { userHash: home.hash, conversationId: context?.conversationId ?? null, threadId, runtime: "codex-user", durationMs: Date.now() - startedAt, toolCalls: tools.length, tools, outcome: /timed out/i.test(message) ? "timeout" : "error", errorCode: translated instanceof AppError ? translated.code : "INTERNAL" });
          throw translated;
        }
      });
    },
    async structured(prompt, schema, context?: TurnContext) {
      if (!context?.userId) throw new AppError("INTERNAL", "structured() needs a userId");
      const { client } = await connected(context.userId);
      try {
        const model = await client.preferredModel().catch(() => null);
        const threadId = await client.startThread({ model, ephemeral: true });
        const result = await client.runTurn(threadId, prompt, undefined, z.toJSONSchema(schema));
        return schema.parse(JSON.parse(result.text));
      } catch (error) { throw translate(error); }
    },
  };
}
