import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CodexClientLike } from "./account-manager";
import type { MaterializedHome } from "./home";
import type { CodexEvent } from "./client";

/**
 * In-memory stand-in for a Codex App Server, faithful to what the manager
 * relies on: one process per home, auth stored as a file in that home,
 * threads that only exist in the home that created them, device-code login
 * completed by the test, running turns that block eviction.
 */
export class FakeCodexServer extends EventEmitter implements CodexClientLike {
  static spawns = 0;
  static threadsByHome = new Map<string, Set<string>>();
  private alive = false;
  private turns = new Map<string, string>();
  private counter = 0;
  private pid_: number | null = null;
  /** Threads loaded in this process instance; a respawn starts empty, exactly like Codex. */
  private loaded = new Set<string>();
  lastLoginId: string | null = null;
  /** Options of the last thread/start, so tests can check which user's MCP config was attached. */
  lastStartOptions: unknown = null;
  failTurnWith: Error | null = null;
  lastActivityAt = Date.now();
  startedAt: number | null = null;
  account_: { type: string; email?: string; planType?: string } | null = null;
  rateLimitsResult: unknown = null;
  failReady = false;
  turnDelayMs = 0;
  constructor(public readonly home: MaterializedHome) { super(); }

  get activeTurns() { return this.turns.size; }
  get pid() { return this.alive ? this.pid_ : null; }
  touch() { this.lastActivityAt = Date.now(); }
  state(): "connected" | "connecting" | "disconnected" { return this.alive ? "connected" : "disconnected"; }
  async ready() {
    if (this.failReady) throw new Error("codex ENOENT");
    if (!this.alive) { FakeCodexServer.spawns++; this.pid_ = 4000 + FakeCodexServer.spawns; this.alive = true; this.startedAt = Date.now(); }
    if (existsSync(join(this.home.path, "auth.json"))) this.account_ ??= { type: "chatgpt", email: `${this.home.hash.slice(0, 4)}@example.com`, planType: "free" };
  }
  async account() { return { account: this.account_, requiresOpenaiAuth: !this.account_ }; }
  async rateLimits() { return (this.rateLimitsResult ?? { rateLimits: { primary: { usedPercent: 12, windowDurationMins: 43200, resetsAt: 1792368482 } } }) as never; }
  async preferredModel() { return "fake-model"; }
  async startDeviceLogin() { this.lastLoginId = `login-${++this.counter}`; return { type: "chatgptDeviceCode", loginId: this.lastLoginId, verificationUrl: "https://auth.example/device", userCode: "ABCD-1234" }; }
  async cancelLogin() { return null; }
  async logout() { this.account_ = null; return null; }
  /** The test "completes" the device login: Codex writes auth.json into the home and notifies. */
  completeLogin(loginId: string, email = "user@example.com") {
    mkdirSync(this.home.path, { recursive: true });
    writeFileSync(join(this.home.path, "auth.json"), "{\"fake\":true}", { mode: 0o600 });
    this.account_ = { type: "chatgpt", email, planType: "plus" };
    this.emit("event", { method: "account/login/completed", params: { loginId, success: true } } satisfies CodexEvent);
  }
  /** Threads live as files in the home, like Codex's rollouts: deleting the home deletes them. */
  private threadFile(threadId: string) { return join(this.home.path, "threads", threadId); }
  private hasThread(threadId: string) { return existsSync(this.threadFile(threadId)); }
  async startThread(options?: unknown) {
    this.lastStartOptions = options ?? null;
    const id = `thread-${this.home.hash.slice(0, 6)}-${++this.counter}-${Date.now().toString(36)}`;
    mkdirSync(join(this.home.path, "threads"), { recursive: true }); writeFileSync(this.threadFile(id), ""); this.loaded.add(id);
    const set = FakeCodexServer.threadsByHome.get(this.home.path) ?? new Set(); set.add(id); FakeCodexServer.threadsByHome.set(this.home.path, set);
    return id;
  }
  async resumeThread(threadId: string) { if (!this.hasThread(threadId)) throw new Error(`no rollout found for thread id ${threadId}`); this.loaded.add(threadId); return threadId; }
  async listThreads() { return { data: [...(FakeCodexServer.threadsByHome.get(this.home.path) ?? [])].filter((id) => this.hasThread(id)) }; }
  async runTurn(threadId: string, prompt: string, onEvent?: (event: CodexEvent) => void) {
    if (!this.account_) throw new Error("not signed in");
    if (!this.loaded.has(threadId)) throw new Error(`thread not found: ${threadId}`);
    if (this.failTurnWith) throw this.failTurnWith;
    const turnId = `turn-${++this.counter}`; this.turns.set(threadId, turnId); this.touch();
    onEvent?.({ method: "item/started", params: { threadId, item: { type: "mcpToolCall", tool: "list_tasks" } } });
    if (this.turnDelayMs) await new Promise((r) => setTimeout(r, this.turnDelayMs));
    onEvent?.({ method: "item/agentMessage/delta", params: { threadId, delta: `echo:${prompt}` } });
    this.turns.delete(threadId); this.touch();
    return { text: `echo:${prompt}`, turnId };
  }
  async interruptAll() { this.turns.clear(); }
  async close() { this.alive = false; this.turns.clear(); this.loaded.clear(); this.emit("disconnected", new Error("Codex App Server exited (0)")); }
  crash() { this.alive = false; this.turns.clear(); this.loaded.clear(); this.emit("disconnected", new Error("Codex App Server exited (137)")); }
}

export class MemoryConnectionStore {
  rows = new Map<string, import("./account-manager").ConnectionState>();
  async get(userId: string) { return this.rows.get(userId) ?? null; }
  async upsert(userId: string, patch: import("./account-manager").ConnectionPatch) {
    const current = this.rows.get(userId) ?? { userId, status: "disconnected" as const, accountEmail: null, accountType: null, planType: null, rateLimits: null, lastError: null, connectedAt: null, updatedAt: null };
    const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
    this.rows.set(userId, next); return next;
  }
}
