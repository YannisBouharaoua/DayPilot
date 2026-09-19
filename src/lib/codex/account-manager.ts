import type { EventEmitter } from "node:events";
import { AppError } from "@/lib/errors/app-error";
import { agentLog } from "@/lib/observability/agent-log";
import { ensureHome, hasStoredAuth, homeHash, homePath, removeHome, type HomeConfigOptions, type MaterializedHome } from "./home";
import type { CodexAppServer, CodexEvent, CodexRateLimits, CodexRateLimitSnapshot } from "./client";

/**
 * The single owner of the relation  IRO user ↔ CODEX_HOME ↔ Codex App Server.
 *
 * Nothing else builds a home path or spawns a per-user process. Processes are
 * started on demand, reused while active, evicted after an idle TTL (never
 * during a turn), capped globally, and all stopped on shutdown. Login is the
 * device-code flow; credentials stay inside the home and are never read.
 *
 * Current implementation assumes a single IRO backend instance: the process
 * pool, the spawn mutexes and the login timers live in memory.
 */
export type ConnectionStatus = "disconnected" | "pending" | "connected" | "disconnecting" | "error";
export type ConnectionErrorCode = "LOGIN_TIMEOUT" | "LOGIN_CANCELLED" | "CODEX_NOT_SIGNED_IN" | "CODEX_UNAVAILABLE" | "PROCESS_CRASH" | "RATE_LIMITED" | "UNKNOWN";

export type RateLimitWindow = { usedPercent: number | null; windowDurationMins: number | null; resetsAt: number | null };
export type RateLimitsSummary = { planType: string | null; limitId: string | null; limitName: string | null; primary: RateLimitWindow | null; secondary: RateLimitWindow | null; credits: unknown; ordinaryUsageAllowed: boolean | null };

export type ConnectionState = {
  userId: string;
  status: ConnectionStatus;
  accountEmail: string | null;
  accountType: string | null;
  planType: string | null;
  rateLimits: RateLimitsSummary | null;
  lastError: ConnectionErrorCode | null;
  connectedAt: string | null;
  updatedAt: string | null;
};
export type ConnectionPatch = Partial<Omit<ConnectionState, "userId" | "updatedAt">>;

/** Persistence of the non-secret connection state (a Prisma table in the app, a Map in tests). */
export interface ConnectionStore {
  get(userId: string): Promise<ConnectionState | null>;
  upsert(userId: string, patch: ConnectionPatch): Promise<ConnectionState>;
}
/** After a disconnect, Codex threads referenced by IRO conversations no longer exist. */
export interface ThreadCleanup { clearThreads(userId: string): Promise<void> }

/** What the manager needs from a client; `CodexAppServer` satisfies it, tests use a fake. */
export type CodexClientLike = Pick<CodexAppServer, "ready" | "state" | "account" | "rateLimits" | "startDeviceLogin" | "cancelLogin" | "logout" | "startThread" | "resumeThread" | "runTurn" | "listThreads" | "interruptAll" | "close" | "touch" | "preferredModel"> & Pick<EventEmitter, "on" | "off"> & {
  readonly activeTurns: number; lastActivityAt: number; startedAt: number | null; readonly pid: number | null;
};

export type ManagerOptions = {
  store: ConnectionStore;
  threads: ThreadCleanup;
  createClient: (home: MaterializedHome) => CodexClientLike;
  env?: Record<string, string | undefined>;
  cwd?: string;
  homeConfig?: HomeConfigOptions;
  idleTtlMs?: number;
  maxProcesses?: number;
  loginTimeoutMs?: number;
  disconnectGraceMs?: number;
  now?: () => number;
};

type Entry = { userId: string; home: MaterializedHome; client: CodexClientLike; spawning: Promise<void> | null; login: { id: string; timer: NodeJS.Timeout } | null; disconnecting: boolean; stopping: boolean };

const NEVER_LOG = /token|secret|cookie|auth|credential|password/i;
const sanitize = (message: string) => message.replace(/[A-Za-z0-9_-]{32,}/g, "[redacted]").slice(0, 200);

export function errorCode(error: unknown): ConnectionErrorCode {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof AppError && error.code === "CODEX_NOT_SIGNED_IN") return "CODEX_NOT_SIGNED_IN";
  if (/usage limit|rate limit|credits/i.test(message)) return "RATE_LIMITED";
  if (/timed out|timeout/i.test(message)) return "LOGIN_TIMEOUT";
  if (/cancel/i.test(message)) return "LOGIN_CANCELLED";
  if (/exited|disconnected|crash/i.test(message)) return "PROCESS_CRASH";
  if (/ENOENT|unavailable|spawn/i.test(message)) return "CODEX_UNAVAILABLE";
  return "UNKNOWN";
}

function window(value: unknown): RateLimitWindow | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  return { usedPercent: num(v.usedPercent), windowDurationMins: num(v.windowDurationMins), resetsAt: num(v.resetsAt) };
}

/** Tolerant normalization: the spike showed `primary` alone; planType/limitId/credits/secondary may be missing. */
export function normalizeRateLimits(raw: CodexRateLimits | CodexRateLimitSnapshot | null | undefined): RateLimitsSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const snapshot = ("rateLimits" in raw ? raw.rateLimits : raw) as CodexRateLimitSnapshot | null | undefined;
  if (!snapshot) return null;
  const str = (x: unknown) => (typeof x === "string" ? x : null);
  return {
    planType: str(snapshot.planType), limitId: str(snapshot.limitId), limitName: str(snapshot.limitName),
    primary: window(snapshot.primary), secondary: window(snapshot.secondary), credits: snapshot.credits ?? null,
    ordinaryUsageAllowed: "ordinaryUsageAllowed" in raw && typeof raw.ordinaryUsageAllowed === "boolean" ? raw.ordinaryUsageAllowed : null,
  };
}

export class CodexAccountManager {
  private entries = new Map<string, Entry>();
  private evictionTimer: NodeJS.Timeout | null = null;
  readonly idleTtlMs: number;
  readonly maxProcesses: number;
  readonly loginTimeoutMs: number;
  readonly disconnectGraceMs: number;
  private readonly now: () => number;

  constructor(private readonly deps: ManagerOptions) {
    const env = deps.env ?? process.env;
    this.idleTtlMs = deps.idleTtlMs ?? Number(env.CODEX_IDLE_TTL_MS ?? 600_000);
    this.maxProcesses = deps.maxProcesses ?? Number(env.CODEX_MAX_PROCESSES ?? 8);
    this.loginTimeoutMs = deps.loginTimeoutMs ?? 15 * 60_000;
    this.disconnectGraceMs = deps.disconnectGraceMs ?? 20_000;
    this.now = deps.now ?? Date.now;
  }

  get activeProcesses() { return [...this.entries.values()].filter((e) => e.client.state() !== "disconnected").length; }
  /** The user's home, created on disk with IRO's config (used when a process is about to start). */
  homeFor(userId: string): MaterializedHome {
    return ensureHome(userId, this.deps.homeConfig ?? { model: (this.deps.env ?? process.env).IRO_CODEX_MODEL ?? null }, this.deps.env ?? process.env, this.deps.cwd);
  }
  /** Where the user's home would be, without creating anything (status, disconnect). */
  homeLocation(userId: string): { hash: string; path: string } {
    const env = this.deps.env ?? process.env;
    return { hash: homeHash(userId, env), path: homePath(userId, env, this.deps.cwd) };
  }

  /** A ready client for this user: reused when alive, spawned otherwise (one spawn at a time per user). */
  async acquire(userId: string): Promise<{ client: CodexClientLike; home: MaterializedHome }> {
    const entry = this.entries.get(userId);
    if (entry?.disconnecting) throw new AppError("CODEX_NOT_SIGNED_IN", "ChatGPT is being disconnected", { retryable: false });
    if (entry && entry.client.state() !== "disconnected") { entry.client.touch(); return { client: entry.client, home: entry.home }; }
    if (entry?.spawning) { await entry.spawning; return { client: entry.client, home: entry.home }; }
    // Register the entry before any await so a concurrent acquire for the same user joins this spawn.
    const home = this.homeFor(userId);
    const client = this.deps.createClient(home);
    const fresh: Entry = { userId, home, client, spawning: null, login: null, disconnecting: false, stopping: false };
    this.entries.set(userId, fresh);
    fresh.spawning = (async () => { await this.makeRoom(userId); await this.boot(fresh); })().finally(() => { fresh.spawning = null; });
    try { await fresh.spawning; }
    catch (error) { if (this.entries.get(userId) === fresh) this.entries.delete(userId); throw error; }
    return { client, home };
  }

  private async boot(entry: Entry) {
    const { client, userId, home } = entry;
    try {
      await client.ready();
    } catch (error) {
      this.entries.delete(userId);
      await this.deps.store.upsert(userId, { lastError: errorCode(error) });
      agentLog("process.error", { userHash: home.hash, code: errorCode(error), detail: sanitize(String(error)) });
      throw new AppError("CODEX_UNAVAILABLE", "IRO could not start its assistant", { details: sanitize(String(error)) });
    }
    client.on("event", (event: CodexEvent) => { void this.onEvent(entry, event); });
    client.on("disconnected", (error: Error) => {
      if (this.entries.get(userId) === entry) this.entries.delete(userId);
      // An exit we asked for (eviction, shutdown, disconnect) is not a crash.
      if (!entry.disconnecting && !entry.stopping) { void this.deps.store.upsert(userId, { lastError: "PROCESS_CRASH" }); agentLog("process.crash", { userHash: home.hash, detail: sanitize(error.message), activeProcesses: this.activeProcesses }); }
    });
    agentLog("process.start", { userHash: home.hash, pid: client.pid, activeProcesses: this.activeProcesses });
    // Authentication is not a startup condition: a process must run for the device-code login itself.
    await this.refresh(entry);
  }

  /** account/read, then rate limits when a ChatGPT account is present; persists the non-secret summary. */
  private async refresh(entry: Entry): Promise<ConnectionState> {
    const account = await entry.client.account().catch(() => null);
    if (!account?.account) {
      const current = await this.deps.store.get(entry.userId);
      const status: ConnectionStatus = current?.status === "pending" && entry.login ? "pending" : "disconnected";
      return this.deps.store.upsert(entry.userId, { status, accountEmail: null, accountType: null, planType: null, rateLimits: null });
    }
    const limits = await entry.client.rateLimits().catch(() => null);
    const summary = normalizeRateLimits(limits);
    const previous = await this.deps.store.get(entry.userId);
    return this.deps.store.upsert(entry.userId, {
      status: "connected", accountEmail: account.account.email ?? null, accountType: account.account.type ?? null,
      planType: summary?.planType ?? account.account.planType ?? null, rateLimits: summary, lastError: null,
      connectedAt: previous?.connectedAt ?? new Date(this.now()).toISOString(),
    });
  }

  private async onEvent(entry: Entry, event: CodexEvent) {
    if (event.method === "account/rateLimits/updated") {
      const summary = normalizeRateLimits((event.params.rateLimits ?? event.params) as CodexRateLimitSnapshot);
      if (summary) await this.deps.store.upsert(entry.userId, { rateLimits: summary, ...(summary.planType ? { planType: summary.planType } : {}) });
      return;
    }
    if (event.method === "account/updated") { await this.refresh(entry); return; }
    if (event.method === "mcpServer/startupStatus/updated") {
      // Tool availability per thread: a failed IRO MCP start means the model runs without tools.
      const params = event.params as { name?: string; status?: string; failureReason?: string | null; error?: string | null };
      if (params.status !== "starting") agentLog("mcp.status", { userHash: entry.home.hash, server: params.name, status: params.status, detail: sanitize(String(params.failureReason ?? params.error ?? "")) });
      return;
    }
    if (event.method === "account/login/completed") {
      const params = event.params as { loginId?: string; success?: boolean; error?: string };
      if (entry.login && params.loginId && params.loginId !== entry.login.id) return;
      this.clearLogin(entry);
      if (params.success === false) {
        await this.deps.store.upsert(entry.userId, { status: "error", lastError: "UNKNOWN" });
        agentLog("login.failed", { userHash: entry.home.hash, detail: sanitize(params.error ?? "") });
        return;
      }
      const state = await this.refresh(entry);
      agentLog("login.completed", { userHash: entry.home.hash, status: state.status, planType: state.planType });
    }
  }

  /** Starts the device-code login. The process is spawned even though no account exists yet. */
  async startLogin(userId: string): Promise<{ verificationUrl: string; userCode: string; expiresAt: string }> {
    const { client } = await this.acquire(userId);
    const entry = this.entries.get(userId)!;
    if (entry.login) await this.cancelLogin(userId);
    const started = await client.startDeviceLogin();
    const timer = setTimeout(() => { void this.expireLogin(entry, started.loginId); }, this.loginTimeoutMs);
    timer.unref?.();
    entry.login = { id: started.loginId, timer };
    await this.deps.store.upsert(userId, { status: "pending", lastError: null });
    agentLog("login.start", { userHash: entry.home.hash });
    return { verificationUrl: started.verificationUrl, userCode: started.userCode, expiresAt: new Date(this.now() + this.loginTimeoutMs).toISOString() };
  }

  private async expireLogin(entry: Entry, loginId: string) {
    if (entry.login?.id !== loginId) return;
    this.clearLogin(entry);
    await entry.client.cancelLogin(loginId).catch(() => undefined);
    const current = await this.deps.store.get(entry.userId);
    if (current?.status === "pending") await this.deps.store.upsert(entry.userId, { status: "error", lastError: "LOGIN_TIMEOUT" });
    agentLog("login.expired", { userHash: entry.home.hash });
  }

  async cancelLogin(userId: string) {
    const entry = this.entries.get(userId);
    if (!entry?.login) return;
    const id = entry.login.id;
    this.clearLogin(entry);
    await entry.client.cancelLogin(id).catch(() => undefined);
    const current = await this.deps.store.get(userId);
    if (current?.status === "pending") await this.deps.store.upsert(userId, { status: "disconnected", lastError: "LOGIN_CANCELLED" });
    agentLog("login.cancelled", { userHash: entry.home.hash });
  }

  private clearLogin(entry: Entry) { if (entry.login) { clearTimeout(entry.login.timer); entry.login = null; } }

  /** Persisted state plus what is observable right now (process alive, stored auth). Never touches auth.json content. */
  async status(userId: string): Promise<ConnectionState & { processAlive: boolean; hasStoredAuth: boolean }> {
    const stored = await this.deps.store.get(userId);
    const entry = this.entries.get(userId);
    const home = this.homeLocation(userId);
    const state: ConnectionState = stored ?? { userId, status: "disconnected", accountEmail: null, accountType: null, planType: null, rateLimits: null, lastError: null, connectedAt: null, updatedAt: null };
    return { ...state, processAlive: !!entry && entry.client.state() !== "disconnected", hasStoredAuth: hasStoredAuth(home.path) };
  }

  /** True when this user may run turns: connected, with credentials on disk. */
  async isConnected(userId: string) {
    const state = await this.status(userId);
    return state.status === "connected" && state.hasStoredAuth;
  }

  /**
   * Full revocation: refuse new turns, let running turns finish (bounded), interrupt the rest,
   * stop the process, then delete the home and IRO's thread references. Ends disconnected.
   */
  async disconnect(userId: string) {
    const entry = this.entries.get(userId);
    await this.deps.store.upsert(userId, { status: "disconnecting" });
    if (entry) {
      entry.disconnecting = true;
      this.clearLogin(entry);
      const deadline = this.now() + this.disconnectGraceMs;
      while (entry.client.activeTurns > 0 && this.now() < deadline) await new Promise((r) => setTimeout(r, 100));
      if (entry.client.activeTurns > 0) { await entry.client.interruptAll(); await new Promise((r) => setTimeout(r, 500)); }
      await entry.client.logout().catch(() => undefined);
      await entry.client.close();
      if (entry.client.state() !== "disconnected") throw new AppError("INTERNAL", "Could not stop the assistant process");
      this.entries.delete(userId);
    }
    const home = this.homeLocation(userId);
    removeHome(home.path, this.deps.env ?? process.env, this.deps.cwd);
    await this.deps.threads.clearThreads(userId);
    const state = await this.deps.store.upsert(userId, { status: "disconnected", accountEmail: null, accountType: null, planType: null, rateLimits: null, lastError: null, connectedAt: null });
    agentLog("disconnect", { userHash: home.hash, activeProcesses: this.activeProcesses });
    return state;
  }

  /** Stops processes idle longer than the TTL. A process with a running turn is never stopped. */
  async evictIdle() {
    const cutoff = this.now() - this.idleTtlMs;
    for (const entry of [...this.entries.values()]) {
      if (entry.spawning || entry.disconnecting || entry.login || entry.client.activeTurns > 0) continue;
      if (entry.client.lastActivityAt <= cutoff) await this.stop(entry, "idle");
    }
  }

  private async makeRoom(newUserId: string) {
    while (this.activeProcesses >= this.maxProcesses) {
      const victim = [...this.entries.values()].filter((e) => e.userId !== newUserId && !e.spawning && !e.disconnecting && !e.login && e.client.activeTurns === 0).sort((a, b) => a.client.lastActivityAt - b.client.lastActivityAt)[0];
      if (!victim) throw new AppError("CODEX_UNAVAILABLE", "IRO is busy right now, please retry in a moment", { retryable: true });
      await this.stop(victim, "capacity");
    }
  }

  private async stop(entry: Entry, reason: string) {
    entry.stopping = true;
    if (this.entries.get(entry.userId) === entry) this.entries.delete(entry.userId);
    const lifetimeMs = entry.client.startedAt ? this.now() - entry.client.startedAt : null;
    await entry.client.close();
    agentLog("process.stop", { userHash: entry.home.hash, reason, lifetimeMs, activeProcesses: this.activeProcesses });
  }

  /** Server shutdown: stop every process; homes stay on disk. */
  async shutdownAll() {
    this.stopEvictionLoop();
    await Promise.all([...this.entries.values()].map((entry) => this.stop(entry, "shutdown")));
  }

  startEvictionLoop(intervalMs = 30_000) {
    if (this.evictionTimer) return;
    this.evictionTimer = setInterval(() => { void this.evictIdle(); }, intervalMs);
    this.evictionTimer.unref?.();
  }
  stopEvictionLoop() { if (this.evictionTimer) { clearInterval(this.evictionTimer); this.evictionTimer = null; } }

  /** For tests and status pages: which users currently have a process. Hashes only. */
  snapshot() { return [...this.entries.values()].map((e) => ({ userHash: e.home.hash, alive: e.client.state() !== "disconnected", activeTurns: e.client.activeTurns, pendingLogin: !!e.login })); }
}

export { NEVER_LOG };
