/**
 * Structured, one-line JSON events about the agent layer (processes, logins,
 * turns). Fields that could carry a secret are dropped by name, and values
 * that look like tokens are redacted, so this log is safe to ship anywhere.
 * Never put message content, emails or credentials in here.
 */
export type AgentLogEvent =
  | "process.start" | "process.stop" | "process.crash" | "process.error"
  | "login.start" | "login.completed" | "login.failed" | "login.cancelled" | "login.expired"
  | "turn.start" | "turn.end" | "disconnect"
  | "mcp.fallback" | "mcp.status";

const FORBIDDEN = /token|secret|cookie|auth|credential|password|email|apikey|api_key/i;
const TOKEN_LIKE = /\b[A-Za-z0-9_-]{40,}\b/g;

export type AgentLogFields = Record<string, string | number | boolean | null | undefined | string[]>;

let sink: (line: string) => void = (line) => { if (process.env.NODE_ENV !== "test") process.stderr.write(line + "\n"); };
/** Tests swap the sink to capture events. */
export function setAgentLogSink(next: ((line: string) => void) | null) { sink = next ?? ((line) => { process.stderr.write(line + "\n"); }); }

export function sanitizeFields(fields: AgentLogFields): AgentLogFields {
  const out: AgentLogFields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (FORBIDDEN.test(key)) continue;
    if (typeof value === "string") out[key] = value.replace(TOKEN_LIKE, "[redacted]").slice(0, 300);
    else if (Array.isArray(value)) out[key] = value.map((v) => String(v).slice(0, 80)).slice(0, 30);
    else out[key] = value;
  }
  return out;
}

export function agentLog(event: AgentLogEvent, fields: AgentLogFields = {}) {
  sink(JSON.stringify({ ts: new Date().toISOString(), scope: "iro.agent", event, ...sanitizeFields(fields) }));
}
