import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { EventEmitter } from "node:events";
import { agentPolicy } from "@/lib/agent/prompt";

export type CodexEvent = { method: string; params: Record<string, unknown> };
type RpcResponse = { id?: number; result?: unknown; error?: { code: number; message: string }; method?: string; params?: Record<string, unknown> };
export type CodexModel = { id: string; model: string; displayName: string; hidden?: boolean; isDefault?: boolean };
export type CodexAccount = { account: { type: string; email?: string; planType?: string } | null; requiresOpenaiAuth: boolean };
/** `account/rateLimits/read` result; every field is optional in practice (the spike saw `primary` only). */
export type CodexRateLimitWindow = { usedPercent?: number; windowDurationMins?: number; resetsAt?: number };
export type CodexRateLimitSnapshot = { planType?: string | null; limitId?: string | null; limitName?: string | null; primary?: CodexRateLimitWindow | null; secondary?: CodexRateLimitWindow | null; credits?: unknown };
export type CodexRateLimits = { rateLimits?: CodexRateLimitSnapshot | null; rateLimitsByLimitId?: Record<string, CodexRateLimitSnapshot> | null; ordinaryUsageAllowed?: boolean };

type Deferred = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };

export type CodexClientOptions = {
  /** Directory Codex keeps its auth, threads and state in. Omitted = the machine's own ~/.codex (legacy). */
  codexHome?: string;
  /** Working directory of the process and default cwd of threads. */
  cwd?: string;
  binary?: string;
  /** Base environment; secrets are always stripped before spawning. */
  env?: Record<string, string | undefined>;
};

export class CodexAppServer extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  private connecting: Promise<void> | null = null;
  private nextId = 1;
  private requests = new Map<number, Deferred>();
  private stderr = "";
  private initialized = false;
  /** Turns currently running on this process (never evict while > 0). */
  private running = new Map<string, string>(); // threadId → turnId
  readonly options: CodexClientOptions;
  startedAt: number | null = null;
  lastActivityAt = Date.now();

  constructor(options: CodexClientOptions = {}) {
    super();
    this.options = options;
  }

  get activeTurns() { return this.running.size; }
  get pid() { return this.process?.pid ?? null; }
  touch() { this.lastActivityAt = Date.now(); }

  private send(message: object) {
    if (!this.process?.stdin.writable) throw new Error("Codex App Server is disconnected");
    this.process.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private onLine(line: string) {
    let message: RpcResponse;
    try { message = JSON.parse(line) as RpcResponse; } catch { return; }
    if (typeof message.id === "number" && !message.method) {
      const deferred = this.requests.get(message.id);
      if (!deferred) return;
      clearTimeout(deferred.timer);
      this.requests.delete(message.id);
      if (message.error) deferred.reject(new Error(message.error.message));
      else deferred.resolve(message.result);
      return;
    }
    if (typeof message.id === "number" && message.method) {
      // The application never grants Codex shell, filesystem, or network escalations.
      this.send({ id: message.id, error: { code: -32000, message: "IRO declined this request" } });
      this.emit("approval-denied", message.method);
      return;
    }
    if (message.method) this.emit("event", { method: message.method, params: message.params ?? {} } satisfies CodexEvent);
  }

  private async connect() {
    const env = { ...(this.options.env ?? process.env) } as NodeJS.ProcessEnv;
    for (const key of Object.keys(env)) {
      // Never hand Codex our secrets, an API key (would bypass the ChatGPT login), or another user's home.
      if (/^(GOOGLE_|DAYPILOT_ENCRYPTION_KEY|DAYPILOT_API_TOKEN|IRO_CODEX_PATH_SECRET|OPENAI_API_KEY|DATABASE_URL|DIRECT_URL|SHADOW_DATABASE_URL|TEST_DATABASE_URL|NEON_[A-Z_]*|PG[A-Z_]*|CODEX_HOME)$/.test(key) || /^(GOOGLE_)/.test(key)) delete env[key];
    }
    if (this.options.codexHome) env.CODEX_HOME = this.options.codexHome;
    const child = spawn(/* turbopackIgnore: true */ this.options.binary ?? process.env.CODEX_BINARY ?? "codex", ["app-server", "--stdio"], {
      cwd: this.options.cwd ?? process.cwd(), env, stdio: ["pipe", "pipe", "pipe"],
    });
    this.process = child;
    this.startedAt = Date.now();
    this.stderr = "";
    createInterface({ input: child.stdout }).on("line", (line) => this.onLine(line));
    child.stderr.on("data", (chunk: Buffer) => { this.stderr = (this.stderr + chunk.toString()).slice(-4000); });
    child.on("error", (error) => this.disconnect(error));
    child.on("exit", (code) => this.disconnect(new Error(`Codex App Server exited (${code}): ${this.stderr}`)));
    await this.requestRaw("initialize", { clientInfo: { name: "daypilot", title: "IRO", version: "0.1.0" } }, 15000);
    this.send({ method: "initialized", params: {} });
    this.initialized = true;
  }

  private disconnect(error: Error) {
    this.process = null;
    this.connecting = null;
    this.initialized = false;
    this.running.clear();
    for (const deferred of this.requests.values()) {
      clearTimeout(deferred.timer);
      deferred.reject(error);
    }
    this.requests.clear();
    this.emit("disconnected", error);
  }

  async ready() {
    if (this.connecting) return this.connecting;
    if (!this.process) {
      this.connecting ??= this.connect().catch((error) => { this.disconnect(error); throw error; });
      await this.connecting;
    }
  }

  /** Process-level state, independent of whether a ChatGPT account is signed in. */
  state(): "connected" | "connecting" | "disconnected" {
    if (this.process && this.initialized) return "connected";
    if (this.process || this.connecting) return "connecting";
    return "disconnected";
  }

  /** Kills the process and resolves once it has exited (or immediately when nothing runs). */
  close(): Promise<void> {
    const child = this.process;
    this.process = null;
    this.connecting = null;
    this.initialized = false;
    this.running.clear();
    if (!child || child.exitCode !== null) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { clearTimeout(force); resolve(); };
      child.once("exit", done);
      child.kill();
      const force = setTimeout(() => { child.kill("SIGKILL"); }, 3000);
    });
  }

  private requestRaw(method: string, params?: object, timeoutMs = 30000): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.requests.delete(id); reject(new Error(`Codex ${method} timed out`)); }, timeoutMs);
      this.requests.set(id, { resolve, reject, timer });
      try { this.send({ id, method, ...(params === undefined ? {} : { params }) }); }
      catch (error) { clearTimeout(timer); this.requests.delete(id); reject(error); }
    });
  }

  async request<T>(method: string, params?: object, timeoutMs?: number): Promise<T> {
    await this.ready();
    return this.requestRaw(method, params, timeoutMs) as Promise<T>;
  }

  async account() {
    return this.request<{ account: { type: string; email?: string; planType?: string } | null; requiresOpenaiAuth: boolean }>("account/read", { refreshToken: false });
  }

  async startLogin() {
    return this.request<{ type: string; loginId: string; authUrl: string }>("account/login/start", {
      type: "chatgpt", useHostedLoginSuccessPage: true, appBrand: "codex",
    });
  }

  async startDeviceLogin() {
    return this.request<{ type: string; loginId: string; verificationUrl: string; userCode: string }>("account/login/start", { type: "chatgptDeviceCode" });
  }

  async cancelLogin(loginId: string) {
    return this.request<unknown>("account/login/cancel", { loginId });
  }

  async logout() {
    return this.request<unknown>("account/logout", {});
  }

  async rateLimits() {
    return this.request<CodexRateLimits>("account/rateLimits/read", {});
  }

  async listThreads(limit = 50) {
    return this.request<{ data?: unknown[]; threads?: unknown[] }>("thread/list", { limit });
  }

  /** Asks Codex to stop a running turn on a thread; used when a user disconnects mid-turn. */
  async interruptThread(threadId: string) {
    const turnId = this.running.get(threadId);
    if (!turnId) return false;
    await this.request("turn/interrupt", { threadId, turnId }).catch(() => undefined);
    return true;
  }

  async interruptAll() {
    await Promise.all([...this.running.keys()].map((threadId) => this.interruptThread(threadId)));
  }

  async models() {
    const result = await this.request<{ data: CodexModel[]; nextCursor: string | null }>("model/list", { limit: 100, includeHidden: false });
    return result.data;
  }

  async preferredModel() {
    const models = await this.models();
    return models.find((item) => item.model === "gpt-5.6-terra" && !item.hidden)?.model ?? models.find((item) => item.isDefault)?.model ?? null;
  }

  async startThread(options: { model: string | null; config?: Record<string, unknown>; cwd?: string; ephemeral?: boolean }) {
    const result = await this.request<{ thread: { id: string } }>("thread/start", {
      ...(options.model ? { model: options.model } : {}),
      cwd: options.cwd ?? process.cwd(),
      approvalPolicy: "never",
      sandbox: "read-only",
      serviceName: "daypilot",
      ...(options.ephemeral ? { ephemeral: true } : {}),
      baseInstructions: agentPolicy,
      ...(options.config ? { config: options.config } : {}),
    });
    return result.thread.id;
  }

  async resumeThread(threadId: string, config?: Record<string, unknown>) {
    const result = await this.request<{ thread: { id: string } }>("thread/resume", { threadId, ...(config ? { config } : {}) });
    return result.thread.id;
  }

  async runTurn(threadId: string, prompt: string, onEvent?: (event: CodexEvent) => void, outputSchema?: object) {
    let text = "";
    let turnId: string | null = null;
    this.touch();
    return new Promise<{ text: string; turnId: string }>(async (resolve, reject) => {
      const timeout = setTimeout(() => { cleanup(); reject(new Error("Codex turn timed out")); }, 180000);
      const listener = (event: CodexEvent) => {
        if (event.params.threadId && event.params.threadId !== threadId) return;
        onEvent?.(event);
        if (event.method === "item/agentMessage/delta" && typeof event.params.delta === "string") text += event.params.delta;
        if (event.method === "turn/completed") {
          const turn = event.params.turn as { id?: string; status?: string; error?: { message?: string } } | undefined;
          if (turnId && turn?.id !== turnId) return;
          cleanup();
          if (turn?.status === "completed") resolve({ text, turnId: turn.id ?? turnId ?? "" });
          else reject(new Error(turn?.error?.message ?? `Codex turn ${turn?.status ?? "failed"}`));
        }
      };
      const disconnected = (error: Error) => { cleanup(); reject(error); };
      const cleanup = () => { clearTimeout(timeout); this.off("event", listener); this.off("disconnected", disconnected); this.running.delete(threadId); this.touch(); };
      this.on("event", listener);
      this.on("disconnected", disconnected);
      try {
        const result = await this.request<{ turn: { id: string } }>("turn/start", {
          threadId, input: [{ type: "text", text: prompt }],
          ...(outputSchema ? { outputSchema } : {}),
        });
        turnId = result.turn.id;
        this.running.set(threadId, turnId);
      } catch (error) { cleanup(); reject(error); }
    });
  }
}

/** Legacy singleton: one process bound to this machine's own ~/.codex. Used only by the `codex-legacy` runtime. */
const globalCodex = globalThis as unknown as { daypilotCodex?: CodexAppServer };
export const codex = globalCodex.daypilotCodex ?? new CodexAppServer();
if (process.env.NODE_ENV !== "production") globalCodex.daypilotCodex = codex;
