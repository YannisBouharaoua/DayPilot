import { calendar as calendarApi, gmail as gmailApi } from "@/lib/google/sdk";
import { db } from "@/lib/db";
import { codex } from "@/lib/codex/client";
import { authorizedGoogleClient, GOOGLE_SCOPES } from "@/lib/google/oauth";
import { toAppError } from "@/lib/errors/app-error";
import { runtimeInfo, type RuntimeInfo } from "@/lib/runtime/mode";
import { runtimeId, type RuntimeId } from "@/lib/agent/runtime";
import { codexAccounts } from "@/lib/codex/manager";
import type { ConnectionErrorCode, ConnectionStatus, RateLimitsSummary } from "@/lib/codex/account-manager";

export type ConnectionState = "connected" | "disconnected" | "connecting" | "error";
export type ServiceStatus = { state: ConnectionState; detail: string | null; error: string | null };
export type CodexStatus = ServiceStatus & {
  account: string | null; model: string | null; modelId: string | null;
  /** Per-user fields (codex-user runtime). */
  connection?: ConnectionStatus; planType?: string | null; rateLimits?: RateLimitsSummary | null; lastError?: ConnectionErrorCode | null; pendingLogin?: boolean;
};
export type GoogleStatus = ServiceStatus & { email: string | null; configured: boolean; scopes: string[] };

export type ConnectivityStatus = {
  agentRuntime: RuntimeId;
  codex: CodexStatus;
  google: GoogleStatus;
  gmail: ServiceStatus;
  calendar: ServiceStatus;
  runtime: RuntimeInfo;
  checkedAt: string;
};

const none: ServiceStatus = { state: "disconnected", detail: null, error: null };

/** ChatGPT connection of one user (codex-user runtime): read from the account manager, never from the process of another user. */
export async function userCodexStatus(userId: string): Promise<CodexStatus> {
  const state = await codexAccounts().status(userId);
  const connected = state.status === "connected" && state.hasStoredAuth;
  const map: Record<ConnectionStatus, ConnectionState> = { connected: connected ? "connected" : "disconnected", pending: "connecting", disconnecting: "connecting", disconnected: "disconnected", error: "error" };
  return {
    state: map[state.status], detail: state.status === "pending" ? "Waiting for ChatGPT" : connected ? `${state.planType ? `ChatGPT ${state.planType}` : "ChatGPT"} connected` : null,
    error: state.status === "error" ? state.lastError : null, account: state.accountEmail, model: null, modelId: null,
    connection: state.status, planType: state.planType, rateLimits: state.rateLimits, lastError: state.lastError, pendingLogin: state.status === "pending",
  };
}

export async function codexStatus(): Promise<CodexStatus> {
  if (codex.state() === "connecting") return { ...none, state: "connecting", account: null, model: null, modelId: null };
  try {
    const [account, models] = await Promise.all([codex.account(), codex.models()]);
    const active = models.find((item) => item.model === "gpt-5.6-terra" && !item.hidden) ?? models.find((item) => item.isDefault);
    const signedIn = account.account?.type === "chatgpt";
    return {
      state: signedIn ? "connected" : "disconnected",
      detail: signedIn ? "Codex App Server running" : "Codex is running but no ChatGPT account is signed in",
      error: null,
      account: account.account?.email ?? null,
      model: active?.displayName ?? (signedIn ? "Codex default" : null),
      modelId: active?.model ?? null,
    };
  } catch (error) {
    const app = toAppError(error);
    return { state: "error", detail: null, error: app.message, account: null, model: null, modelId: null };
  }
}

type GoogleProbe = { google: GoogleStatus; gmail: ServiceStatus; calendar: ServiceStatus };
const googleCache = new Map<string, { at: number; value: GoogleProbe }>();
const GOOGLE_CACHE_MS = 60_000;

function googleConfigured() {
  return !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && /^[0-9a-fA-F]{64}$/.test(process.env.DAYPILOT_ENCRYPTION_KEY ?? "");
}

/**
 * Real capability probe: the stored connection only proves a token was
 * granted once. Gmail and Calendar are each verified with a lightweight
 * read; failures are reported per service so the UI can say what to fix.
 */
export async function googleStatus(userId: string, options: { fresh?: boolean } = {}): Promise<GoogleProbe> {
  const cached = googleCache.get(userId);
  if (!options.fresh && cached && Date.now() - cached.at < GOOGLE_CACHE_MS) return cached.value;
  const configured = googleConfigured();
  const connection = await db.googleConnection.findUnique({ where: { userId }, select: { email: true, scope: true } });
  const scopes = connection?.scope.split(/\s+/).filter(Boolean) ?? [];
  const base: GoogleStatus = { ...none, email: connection?.email ?? null, configured, scopes };
  if (!configured) {
    return { google: { ...base, detail: "Add Google OAuth credentials and an encryption key to .env.local" }, gmail: none, calendar: none };
  }
  if (!connection) return { google: { ...base, detail: "Connect Gmail and Calendar to start" }, gmail: none, calendar: none };

  const hasGmail = scopes.some((scope) => scope.includes("gmail"));
  const hasCalendar = scopes.some((scope) => scope.includes("calendar"));
  let auth: Awaited<ReturnType<typeof authorizedGoogleClient>>;
  try { auth = await authorizedGoogleClient(userId); }
  catch (error) {
    const app = toAppError(error);
    const errored: ServiceStatus = { state: "error", detail: null, error: app.message };
    return { google: { ...base, state: "error", error: app.message }, gmail: errored, calendar: errored };
  }

  const probe = async (enabled: boolean, run: () => Promise<unknown>, label: string): Promise<ServiceStatus> => {
    if (!enabled) return { ...none, detail: `${label} permission was not granted` };
    try { await run(); return { state: "connected", detail: null, error: null }; }
    catch (error) { return { state: "error", detail: null, error: toAppError(error).message }; }
  };
  const [gmail, calendar] = await Promise.all([
    probe(hasGmail, () => gmailApi({ version: "v1", auth }).users.getProfile({ userId: "me" }), "Gmail"),
    // The calendar.events scope does not cover calendarList; a 1-item events read is the lightest permitted probe.
    probe(hasCalendar, () => calendarApi({ version: "v3", auth }).events.list({ calendarId: "primary", maxResults: 1, timeMin: new Date().toISOString() }), "Calendar"),
  ]);
  const anyError = gmail.state === "error" || calendar.state === "error";
  const value: GoogleProbe = {
    google: {
      ...base,
      state: anyError ? "error" : "connected",
      error: anyError ? "Some Google permissions no longer work. Reconnect Google." : null,
      detail: anyError ? null : `Granted: ${GOOGLE_SCOPES.filter((scope) => scopes.includes(scope)).length}/${GOOGLE_SCOPES.length} scopes`,
    },
    gmail, calendar,
  };
  googleCache.set(userId, { at: Date.now(), value });
  return value;
}

export function invalidateGoogleStatus(userId?: string) { if (userId) googleCache.delete(userId); else googleCache.clear(); }

export async function connectivityStatus(userId: string, options: { fresh?: boolean } = {}): Promise<ConnectivityStatus> {
  const agent = runtimeId();
  const [codexResult, googleResult] = await Promise.all([agent === "codex-user" ? userCodexStatus(userId) : codexStatus(), googleStatus(userId, options)]);
  return { agentRuntime: agent, codex: codexResult, ...googleResult, runtime: runtimeInfo(), checkedAt: new Date().toISOString() };
}
