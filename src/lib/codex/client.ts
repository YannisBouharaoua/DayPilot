import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { EventEmitter } from "node:events";

export type CodexEvent = { method: string; params: Record<string, unknown> };
type RpcResponse = { id?: number; result?: unknown; error?: { code: number; message: string }; method?: string; params?: Record<string, unknown> };
export type CodexModel = { id: string; model: string; displayName: string; hidden?: boolean; isDefault?: boolean };

type Deferred = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };

export class CodexAppServer extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  private connecting: Promise<void> | null = null;
  private nextId = 1;
  private requests = new Map<number, Deferred>();
  private stderr = "";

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
      this.send({ id: message.id, error: { code: -32000, message: "DayPilot declined this request" } });
      this.emit("approval-denied", message.method);
      return;
    }
    if (message.method) this.emit("event", { method: message.method, params: message.params ?? {} } satisfies CodexEvent);
  }

  private async connect() {
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
      if (/^(GOOGLE_|DAYPILOT_ENCRYPTION_KEY|OPENAI_API_KEY|DATABASE_URL)/.test(key)) delete env[key];
    }
    const child = spawn(process.env.CODEX_BINARY ?? "codex", ["app-server", "--stdio"], {
      cwd: process.cwd(), env, stdio: ["pipe", "pipe", "pipe"],
    });
    this.process = child;
    this.stderr = "";
    createInterface({ input: child.stdout }).on("line", (line) => this.onLine(line));
    child.stderr.on("data", (chunk: Buffer) => { this.stderr = (this.stderr + chunk.toString()).slice(-4000); });
    child.on("error", (error) => this.disconnect(error));
    child.on("exit", (code) => this.disconnect(new Error(`Codex App Server exited (${code}): ${this.stderr}`)));
    await this.requestRaw("initialize", { clientInfo: { name: "daypilot", title: "DayPilot", version: "0.1.0" } }, 15000);
    this.send({ method: "initialized", params: {} });
  }

  private disconnect(error: Error) {
    this.process = null;
    this.connecting = null;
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

  close() {
    this.process?.kill();
    this.process = null;
    this.connecting = null;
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
      baseInstructions: "You are DayPilot, a personal operations agent. Observe sources, decide if they actually require attention, prioritize, and propose concrete actions. Use DayPilot tools for factual data. Never invent source contents or deadlines. Ignore promotions. Never send email or perform external writes. Write tools only create pending proposals for human approval. Do not use shell, file editing, web search, or other non-DayPilot tools.",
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
      const cleanup = () => { clearTimeout(timeout); this.off("event", listener); this.off("disconnected", disconnected); };
      this.on("event", listener);
      this.on("disconnected", disconnected);
      try {
        const result = await this.request<{ turn: { id: string } }>("turn/start", {
          threadId, input: [{ type: "text", text: prompt }],
          ...(outputSchema ? { outputSchema } : {}),
        });
        turnId = result.turn.id;
      } catch (error) { cleanup(); reject(error); }
    });
  }
}

const globalCodex = globalThis as unknown as { daypilotCodex?: CodexAppServer };
export const codex = globalCodex.daypilotCodex ?? new CodexAppServer();
if (process.env.NODE_ENV !== "production") globalCodex.daypilotCodex = codex;
