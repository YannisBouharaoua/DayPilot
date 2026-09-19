import { z } from "zod";
import { codex, type CodexEvent } from "@/lib/codex/client";
import { daypilotMcpConfig } from "@/lib/codex/config";
import { AppError } from "@/lib/errors/app-error";
import type { AgentRuntime, AgentRuntimeEvent } from "../runtime";

/** Codex App Server tool-call events, mapped to runtime events. Anything else (reasoning, plans) is ignored. */
function toolEvent(event: CodexEvent): AgentRuntimeEvent | null {
  if (event.method !== "item/started" && event.method !== "item/completed") return null;
  const item = event.params.item as Record<string, unknown> | undefined;
  if (!item || typeof item.type !== "string" || !/tool|mcp|command/i.test(item.type)) return null;
  const raw = [item.tool, item.name, item.toolName].find((value): value is string => typeof value === "string") ?? "";
  const name = raw.split(/[./:]/).pop() ?? raw;
  return { type: "tool", name, phase: event.method === "item/started" ? "started" : "completed" };
}

/** Codex reports quota and auth problems as plain errors; give them a stable code and a message the UI can act on. */
function translate(error: unknown): unknown {
  const message = error instanceof Error ? error.message : String(error);
  if (/usage limit|rate limit|credits/i.test(message)) return new AppError("CODEX_UNAVAILABLE", "Your ChatGPT usage limit is reached. Try again later or add credits in ChatGPT.", { details: message, retryable: false });
  if (/not signed in|unauthorized|401/i.test(message)) return new AppError("CODEX_NOT_SIGNED_IN", "Connect ChatGPT / Codex in Settings to continue", { details: message });
  return error;
}

async function requireSignedIn() {
  const account = await codex.account();
  if (account.account?.type !== "chatgpt") throw new AppError("CODEX_NOT_SIGNED_IN", "Connect ChatGPT / Codex in Settings to run a live brief");
  return codex.preferredModel();
}

/** Legacy runtime: this machine's own Codex (one shared process, ~/.codex), with IRO's MCP tools attached. */
export function codexRuntime(): AgentRuntime {
  return {
    id: "codex-legacy",
    async openThread({ userId, emailIntent, previousThreadId }) {
      const model = await requireSignedIn();
      const config = daypilotMcpConfig({ emailIntent, userId });
      let threadId: string;
      try { threadId = previousThreadId ? await codex.resumeThread(previousThreadId, config) : await codex.startThread({ model, config }); }
      catch { threadId = await codex.startThread({ model, config }); }
      return { threadId, model: model ?? "Codex default" };
    },
    async runTurn(threadId, prompt, onEvent) {
      try {
        const result = await codex.runTurn(threadId, prompt, (event) => {
          if (!onEvent) return;
          if (event.method === "item/agentMessage/delta" && typeof event.params.delta === "string") { onEvent({ type: "delta", text: event.params.delta }); return; }
          const tool = toolEvent(event);
          if (tool) onEvent(tool);
        });
        return { text: result.text };
      } catch (error) { throw translate(error); }
    },
    async structured(prompt, schema) {
      const model = await requireSignedIn();
      try {
        const threadId = await codex.startThread({ model, ephemeral: true });
        const result = await codex.runTurn(threadId, prompt, undefined, z.toJSONSchema(schema));
        return schema.parse(JSON.parse(result.text));
      } catch (error) { throw translate(error); }
    },
  };
}
