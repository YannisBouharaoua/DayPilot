import { describe, expect, it, vi } from "vitest";

const now = new Date("2026-09-19T10:00:00Z");
const row = (data: Record<string, unknown>) => ({ id: "m1", role: "assistant", kind: "message", content: "", meta: null, createdAt: now, ...data });
const dbMock = vi.hoisted(() => ({
  conversation: { findFirst: vi.fn(async () => ({ id: "c1", userId: "u1", title: null, threadId: "t1" })), create: vi.fn(), update: vi.fn(async () => ({})) },
  chatMessage: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "m1", meta: null, createdAt: new Date("2026-09-19T10:00:00Z"), ...data })), update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "p1", meta: null, createdAt: new Date("2026-09-19T10:00:00Z"), ...data })), findUniqueOrThrow: vi.fn() },
  pendingAction: { findMany: vi.fn(async () => []) },
}));
const runtime = vi.hoisted(() => ({
  runTurn: vi.fn(async (_thread: string, _prompt: string, onEvent: (e: { type: string; phase?: string; name?: string; text?: string }) => void) => {
    onEvent({ type: "tool", phase: "started", name: "list_tasks" });
    onEvent({ type: "delta", text: "Bonjour" });
    return { text: "Bonjour" };
  }),
}));
vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("./runtime", () => ({ agentRuntime: () => runtime }));
vi.mock("@/lib/analysis/brief", () => ({ openAgentThread: async () => ({ threadId: "t1", model: "test" }), runDailyBrief: vi.fn(), briefPhaseLabelsFor: () => ({}) }));
vi.mock("@/lib/runtime/mode", () => ({ isDemoMode: () => false, demoItemFilter: () => ({}), demoPendingFilter: () => ({}) }));

import { runChatTurn, type ChatEvent } from "./chat";

describe("runChatTurn", () => {
  it("forwards every event once and records the activity trail on the pending row", async () => {
    const events: ChatEvent[] = [];
    dbMock.chatMessage.findUniqueOrThrow.mockResolvedValue(row({ id: "um", role: "user", content: "salut" }));
    await runChatTurn("u1", "salut", (event) => events.push(event), { resume: { userMessageId: "um", pendingMessageId: "p1" }, locale: "fr" });
    expect(events.map((e) => e.type)).toEqual(["user", "activity", "delta", "done"]);
    const done = events.find((e) => e.type === "done");
    expect(done && done.type === "done" && done.message.content).toBe("Bonjour");
    const trailUpdate = dbMock.chatMessage.update.mock.calls.find(([args]) => (args as { data: { meta?: string } }).data.meta === JSON.stringify({ activity: ["Liste des tâches…"] }));
    expect(trailUpdate).toBeDefined();
  });
});
