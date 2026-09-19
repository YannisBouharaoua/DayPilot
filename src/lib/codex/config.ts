import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { EMAIL_INTENT_ENV, type EmailIntent } from "@/lib/agent/intent";
import { USER_ID_ENV } from "@/lib/auth/user";
import { agentLog } from "@/lib/observability/agent-log";

/** Bundle produced by `scripts/build-mcp.mjs` (`npm run build:mcp`); one plain-Node process per user, no TypeScript runtime. */
export const MCP_BUNDLE = "dist/mcp/server.mjs";
const MCP_SOURCE = "src/lib/mcp/server.ts";
let warnedFallback = false;

/**
 * Command Codex runs to start IRO's MCP server. The compiled bundle is the
 * only supported form; in development a missing bundle falls back to the
 * TypeScript source through tsx (heavier, ~+15 MB and slower to start) so a
 * checkout still works before the first `npm run dev`/`build:mcp`.
 */
export function mcpServerArgs(env: Record<string, string | undefined> = process.env, cwd = process.cwd()): string[] {
  const bundle = resolve(cwd, MCP_BUNDLE);
  if (existsSync(bundle)) return [bundle];
  if (env.NODE_ENV !== "development") throw new Error(`MCP bundle missing at ${MCP_BUNDLE}; run "npm run build:mcp"`);
  if (!warnedFallback) { warnedFallback = true; agentLog("mcp.fallback", { detail: `bundle missing, running ${MCP_SOURCE} through tsx; run "npm run build:mcp"` }); }
  return ["--import", "tsx", resolve(cwd, MCP_SOURCE)];
}

/**
 * MCP configuration handed to Codex. The subprocess only receives the demo
 * flag, the resolved email intent and the user id; Google credentials, the
 * encryption key, and the database URL are never forwarded.
 */
export function daypilotMcpConfig(options: { emailIntent?: EmailIntent; userId: string }) {
  return {
    mcp_servers: {
      daypilot: {
        command: process.execPath,
        args: mcpServerArgs(),
        env: { DAYPILOT_DEMO: process.env.DAYPILOT_DEMO ?? "true", [EMAIL_INTENT_ENV]: options.emailIntent ?? "draft", [USER_ID_ENV]: options.userId },
        required: true,
        startup_timeout_sec: 20,
      },
    },
    web_search: "disabled",
  };
}
