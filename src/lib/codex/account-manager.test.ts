import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CodexAccountManager, normalizeRateLimits } from "./account-manager";
import { FakeCodexServer, MemoryConnectionStore } from "./fake-client";
import { setAgentLogSink } from "@/lib/observability/agent-log";

let root: string;
let clients: FakeCodexServer[];
let cleared: string[];
let store: MemoryConnectionStore;
let logs: string[];

function manager(overrides: Partial<ConstructorParameters<typeof CodexAccountManager>[0]> = {}) {
  return new CodexAccountManager({
    store, threads: { clearThreads: async (userId) => { cleared.push(userId); } },
    createClient: (home) => { const c = new FakeCodexServer(home); clients.push(c); return c; },
    env: { NODE_ENV: "test", IRO_CODEX_ROOT: root, IRO_CODEX_PATH_SECRET: "s" }, idleTtlMs: 1000, maxProcesses: 2, disconnectGraceMs: 300, ...overrides,
  });
}
async function login(m: CodexAccountManager, userId: string) {
  await m.startLogin(userId);
  const client = clients.find((c) => c.home.hash === m.homeFor(userId).hash)!;
  client.completeLogin(client.lastLoginId!, `${userId}@example.com`);
  await new Promise((r) => setTimeout(r, 10));
  return client;
}

beforeEach(() => { root = mkdtempSync(join(tmpdir(), "iro-mgr-")); clients = []; cleared = []; store = new MemoryConnectionStore(); logs = []; setAgentLogSink((line) => logs.push(line)); FakeCodexServer.spawns = 0; FakeCodexServer.threadsByHome.clear(); });
afterEach(() => { setAgentLogSink(null); rmSync(root, { recursive: true, force: true }); });

describe("CodexAccountManager — isolation", () => {
  it("gives user A and user B distinct homes, processes and accounts", async () => {
    const m = manager();
    const a = await login(m, "alice"); const b = await login(m, "bob");
    expect(a.home.path).not.toBe(b.home.path);
    expect(a.home.path.includes("alice")).toBe(false);
    expect(statSync(a.home.path).mode & 0o777).toBe(0o700);
    expect(a.pid).not.toBe(b.pid);
    expect((await m.status("alice")).accountEmail).toBe("alice@example.com");
    expect((await m.status("bob")).accountEmail).toBe("bob@example.com");
    expect(FakeCodexServer.spawns).toBe(2);
  });

  it("a thread created for A cannot be resumed by B", async () => {
    const m = manager();
    const a = await login(m, "alice"); const b = await login(m, "bob");
    const thread = await a.startThread({ model: null });
    await expect(b.resumeThread(thread)).rejects.toThrow(/no rollout/);
    await expect(a.resumeThread(thread)).resolves.toBe(thread);
  });

  it("disconnecting A removes A's home and threads but leaves B untouched", async () => {
    const m = manager();
    const a = await login(m, "alice"); const b = await login(m, "bob");
    await m.disconnect("alice");
    expect(existsSync(a.home.path)).toBe(false);
    expect(existsSync(b.home.path)).toBe(true);
    expect(cleared).toEqual(["alice"]);
    expect((await m.status("alice")).status).toBe("disconnected");
    expect((await m.status("bob")).status).toBe("connected");
    expect(b.state()).toBe("connected");
    expect(await m.isConnected("alice")).toBe(false);
    // Reading the status must not resurrect the home.
    expect(existsSync(a.home.path)).toBe(false);
  });
});

describe("CodexAccountManager — lifecycle", () => {
  it("spawns on demand, reuses the process, and two concurrent acquires spawn once", async () => {
    const m = manager();
    const [x, y] = await Promise.all([m.acquire("alice"), m.acquire("alice")]);
    expect(x.client).toBe(y.client);
    expect(FakeCodexServer.spawns).toBe(1);
    await m.acquire("alice");
    expect(FakeCodexServer.spawns).toBe(1);
  });

  it("starts a process for a disconnected user without failing, and only the runtime refuses turns", async () => {
    const m = manager();
    const { client } = await m.acquire("alice");
    expect(client.state()).toBe("connected");
    expect((await m.status("alice")).status).toBe("disconnected");
    await expect(client.runTurn("t", "hi")).rejects.toThrow(/not signed in/);
  });

  it("evicts idle processes after the TTL, never during a turn, and resumes the thread after respawn", async () => {
    let now = 1_000_000;
    const m = manager({ now: () => now });
    const a = await login(m, "alice");
    const thread = await a.startThread({ model: null });
    a.turnDelayMs = 200;
    const turn = a.runTurn(thread, "slow");
    await new Promise((r) => setTimeout(r, 20));
    now += 5_000; a.lastActivityAt = 0;
    await m.evictIdle();
    expect(a.state()).toBe("connected");
    await turn;
    a.lastActivityAt = 0;
    await m.evictIdle();
    expect(a.state()).toBe("disconnected");
    expect(m.activeProcesses).toBe(0);
    const { client: again } = await m.acquire("alice");
    expect(again).not.toBe(a);
    await expect(again.resumeThread(thread)).resolves.toBe(thread);
    expect((await m.status("alice")).status).toBe("connected");
  });

  it("caps active processes by stopping the least recently used idle one", async () => {
    const m = manager({ maxProcesses: 2 });
    const a = (await m.acquire("alice")).client as FakeCodexServer; a.lastActivityAt = 1;
    const b = (await m.acquire("bob")).client as FakeCodexServer; b.lastActivityAt = 2;
    await m.acquire("carol");
    expect(m.activeProcesses).toBe(2);
    expect(a.state()).toBe("disconnected");
    expect(b.state()).toBe("connected");
  });

  it("survives a crash: the next acquire respawns on the same home and the crash is recorded", async () => {
    const m = manager();
    const a = await login(m, "alice");
    a.crash();
    expect((await m.status("alice")).lastError).toBe("PROCESS_CRASH");
    const { client } = await m.acquire("alice");
    expect(client).not.toBe(a);
    expect((await m.status("alice")).status).toBe("connected");
  });

  it("handles a deleted home: the next acquire recreates it and the user is simply disconnected", async () => {
    const m = manager();
    const a = await login(m, "alice");
    await a.close();
    rmSync(a.home.path, { recursive: true, force: true });
    const { home } = await m.acquire("alice");
    expect(existsSync(join(home.path, "config.toml"))).toBe(true);
    expect((await m.status("alice")).status).toBe("disconnected");
  });

  it("stops everything on shutdown and keeps homes, without recording a crash", async () => {
    const m = manager();
    const a = await login(m, "alice");
    await m.shutdownAll();
    expect(m.activeProcesses).toBe(0);
    expect(existsSync(a.home.path)).toBe(true);
    expect((await m.status("alice")).lastError).toBeNull();
    expect(logs.some((l) => l.includes("process.crash"))).toBe(false);
  });
});

describe("CodexAccountManager — login, limits, errors", () => {
  it("device login goes pending → connected, and cancel goes back to disconnected with a normalized code", async () => {
    const m = manager();
    const code = await m.startLogin("alice");
    expect(code.userCode).toBe("ABCD-1234");
    expect((await m.status("alice")).status).toBe("pending");
    await m.cancelLogin("alice");
    expect((await m.status("alice"))).toMatchObject({ status: "disconnected", lastError: "LOGIN_CANCELLED" });
    await login(m, "alice");
    expect((await m.status("alice"))).toMatchObject({ status: "connected", planType: "plus", lastError: null });
  });

  it("times out a pending login with LOGIN_TIMEOUT", async () => {
    const m = manager({ loginTimeoutMs: 30 });
    await m.startLogin("alice");
    await new Promise((r) => setTimeout(r, 80));
    expect((await m.status("alice"))).toMatchObject({ status: "error", lastError: "LOGIN_TIMEOUT" });
  });

  it("tolerates missing or partial rate limits and applies live updates", async () => {
    expect(normalizeRateLimits(null)).toBeNull();
    expect(normalizeRateLimits({ rateLimits: { primary: { usedPercent: 3 } } })).toMatchObject({ planType: null, limitId: null, credits: null, primary: { usedPercent: 3, windowDurationMins: null, resetsAt: null }, secondary: null });
    const m = manager();
    const a = await login(m, "alice");
    expect((await m.status("alice")).rateLimits?.primary?.usedPercent).toBe(12);
    a.emit("event", { method: "account/rateLimits/updated", params: { rateLimits: { planType: "plus", primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 1 }, secondary: { usedPercent: 5 } } } });
    await new Promise((r) => setTimeout(r, 10));
    expect((await m.status("alice")).rateLimits).toMatchObject({ planType: "plus", primary: { usedPercent: 40 }, secondary: { usedPercent: 5 } });
  });

  it("records a normalized code when the process cannot start, and never logs secrets", async () => {
    const m = manager({ createClient: (home) => { const c = new FakeCodexServer(home); c.failReady = true; return c; } });
    await expect(m.acquire("alice")).rejects.toMatchObject({ code: "CODEX_UNAVAILABLE" });
    expect((await m.status("alice")).lastError).toBe("CODEX_UNAVAILABLE");
    expect(logs.join("\n")).not.toMatch(/alice|example\.com|auth\.json/);
    expect(logs.some((l) => l.includes('"event":"process.error"'))).toBe(true);
  });
});
