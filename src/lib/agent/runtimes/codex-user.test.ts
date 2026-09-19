import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { CodexAccountManager } from "@/lib/codex/account-manager";
import { FakeCodexServer, MemoryConnectionStore } from "@/lib/codex/fake-client";
import { codexUserRuntime } from "./codex-user";
import { setAgentLogSink } from "@/lib/observability/agent-log";
import type { AgentRuntimeEvent } from "../runtime";

let root: string; let clients: FakeCodexServer[]; let store: MemoryConnectionStore; let logs: string[];
const env = () => ({ NODE_ENV: "test", IRO_CODEX_ROOT: root, IRO_CODEX_PATH_SECRET: "s" });
function setup() {
  const manager = new CodexAccountManager({ store, threads: { clearThreads: async () => {} }, createClient: (home) => { const c = new FakeCodexServer(home); clients.push(c); return c; }, env: env(), maxProcesses: 4 });
  return { manager, runtime: codexUserRuntime(manager) };
}
async function connect(manager: CodexAccountManager, userId: string) {
  await manager.startLogin(userId);
  const client = clients.find((c) => c.home.hash === manager.homeFor(userId).hash)!;
  client.completeLogin(client.lastLoginId!, `${userId}@example.com`);
  await new Promise((r) => setTimeout(r, 10));
  return client;
}

beforeEach(() => { root = mkdtempSync(join(tmpdir(), "iro-rt-")); clients = []; store = new MemoryConnectionStore(); logs = []; setAgentLogSink((l) => logs.push(l)); FakeCodexServer.spawns = 0; FakeCodexServer.threadsByHome.clear(); });
afterEach(() => { setAgentLogSink(null); rmSync(root, { recursive: true, force: true }); });

describe("codex-user runtime", () => {
  it("refuses turns for a user without a ChatGPT connection, but still lets them start the login", async () => {
    const { manager, runtime } = setup();
    await expect(runtime.openThread({ userId: "alice", emailIntent: "draft" })).rejects.toMatchObject({ code: "CODEX_NOT_SIGNED_IN" });
    const code = await manager.startLogin("alice");
    expect(code.userCode).toBeTruthy();
  });

  it("runs a simple message and reports tool calls, with the user's own MCP identity on the thread", async () => {
    const { manager, runtime } = setup();
    const client = await connect(manager, "alice");
    const { threadId } = await runtime.openThread({ userId: "alice", emailIntent: "draft", conversationId: "conv-1" });
    expect(JSON.stringify(client.lastStartOptions)).toContain('"DAYPILOT_USER_ID":"alice"');
    const events: AgentRuntimeEvent[] = [];
    const result = await runtime.runTurn(threadId, "hello", (e) => events.push(e), { userId: "alice", conversationId: "conv-1" });
    expect(result.text).toBe("echo:hello");
    expect(events.find((e) => e.type === "tool")).toMatchObject({ name: "list_tasks", phase: "started" });
    const end = logs.map((l) => JSON.parse(l)).find((l) => l.event === "turn.end");
    expect(end).toMatchObject({ outcome: "completed", toolCalls: 1, tools: ["list_tasks"], conversationId: "conv-1", runtime: "codex-user" });
    expect(logs.join("\n")).not.toMatch(/alice|hello/);
  });

  it("keeps two users completely apart: separate processes, own MCP identity, own replies", async () => {
    const { manager, runtime } = setup();
    const a = await connect(manager, "alice"); const b = await connect(manager, "bob");
    const ta = await runtime.openThread({ userId: "alice", emailIntent: "draft" });
    const tb = await runtime.openThread({ userId: "bob", emailIntent: "draft" });
    expect(JSON.stringify(a.lastStartOptions)).toContain('"DAYPILOT_USER_ID":"alice"');
    expect(JSON.stringify(b.lastStartOptions)).toContain('"DAYPILOT_USER_ID":"bob"');
    a.turnDelayMs = 30;
    const [ra, rb] = await Promise.all([
      runtime.runTurn(ta.threadId, "question from A", undefined, { userId: "alice" }),
      runtime.runTurn(tb.threadId, "question from B", undefined, { userId: "bob" }),
    ]);
    expect(ra.text).toBe("echo:question from A");
    expect(rb.text).toBe("echo:question from B");
    // B can never touch A's thread, even by asking the runtime with the wrong user.
    await expect(runtime.runTurn(ta.threadId, "steal", undefined, { userId: "bob" })).rejects.toThrow();
    expect(a.pid).not.toBe(b.pid);
  });

  it("serializes two turns on the same conversation and lets two conversations of one user run in parallel", async () => {
    const { manager, runtime } = setup();
    const a = await connect(manager, "alice"); a.turnDelayMs = 40;
    const t1 = await runtime.openThread({ userId: "alice", emailIntent: "draft", conversationId: "c1" });
    const t2 = await runtime.openThread({ userId: "alice", emailIntent: "draft", conversationId: "c2" });
    const order: string[] = [];
    const run = (thread: string, label: string) => runtime.runTurn(thread, label, (e) => { if (e.type === "delta") order.push(label); }, { userId: "alice" });
    await Promise.all([run(t1.threadId, "first"), run(t1.threadId, "second"), run(t2.threadId, "other")]);
    expect(order.indexOf("first")).toBeLessThan(order.indexOf("second"));
    expect(a.activeTurns).toBe(0);
    expect(FakeCodexServer.spawns).toBe(1);
  });

  it("maps Codex failures to stable codes: usage limit, timeout, crash mid-turn", async () => {
    const { manager, runtime } = setup();
    const a = await connect(manager, "alice");
    const { threadId } = await runtime.openThread({ userId: "alice", emailIntent: "draft" });
    a.failTurnWith = new Error("You've hit your usage limit");
    await expect(runtime.runTurn(threadId, "x", undefined, { userId: "alice" })).rejects.toMatchObject({ code: "CODEX_UNAVAILABLE", retryable: false });
    a.failTurnWith = new Error("Codex turn timed out");
    await expect(runtime.runTurn(threadId, "x", undefined, { userId: "alice" })).rejects.toMatchObject({ code: "CODEX_UNAVAILABLE", retryable: true });
    expect(logs.map((l) => JSON.parse(l)).filter((l) => l.event === "turn.end").map((l) => l.outcome)).toEqual(["error", "timeout"]);
    a.failTurnWith = null;
    a.crash();
    // Next turn transparently respawns on the same home and resumes the thread.
    await expect(runtime.runTurn(threadId, "back", undefined, { userId: "alice" })).resolves.toEqual({ text: "echo:back" });
    expect(FakeCodexServer.spawns).toBe(2);
  });

  it("structured() needs a user and runs on that user's process", async () => {
    const { manager, runtime } = setup();
    await expect(runtime.structured("p", z.object({ ok: z.boolean() }))).rejects.toMatchObject({ code: "INTERNAL" });
    await connect(manager, "alice");
    await expect(runtime.structured("p", z.object({ ok: z.boolean() }), { userId: "alice" })).rejects.toThrow(); // fake echoes text, not JSON: proves it reached the user's process
  });

  it("after a disconnect the user is refused, and reconnection starts on a fresh home", async () => {
    const { manager, runtime } = setup();
    await connect(manager, "alice");
    const { threadId } = await runtime.openThread({ userId: "alice", emailIntent: "draft" });
    await manager.disconnect("alice");
    await expect(runtime.runTurn(threadId, "x", undefined, { userId: "alice" })).rejects.toMatchObject({ code: "CODEX_NOT_SIGNED_IN" });
    await connect(manager, "alice");
    const again = await runtime.openThread({ userId: "alice", emailIntent: "draft", previousThreadId: threadId });
    expect(again.threadId).not.toBe(threadId);
  });
});
