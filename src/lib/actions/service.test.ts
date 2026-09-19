import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const google = vi.hoisted(() => ({ executeApprovedGoogleWrite: vi.fn(async () => ({ id: "remote" })) }));
const dbMock = vi.hoisted(() => ({ task: { create: vi.fn(async ({ data }: { data: object }) => ({ id: "task-1", ...data })) } }));
vi.mock("@/lib/google/write", () => google);
vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("./repository", () => ({ prismaActionRepository: {} }));

import { createApprovalEngine, type ActionRepository, type StoredAction } from "./engine";

/** Wires the real executor from service.ts to an in-memory repository. */
async function engineWithExecutor() {
  const store = new Map<string, StoredAction>();
  const repository: ActionRepository = {
    async create(input) { const action = { id: "1", ...input, createdAt: new Date(), decidedAt: null, executedAt: null, completedAt: null, result: null, error: null }; store.set(action.id, action); return action; },
    async get(id) { return store.get(id) ?? null; },
    async replaceArguments() { return true; },
    async transition(id, from, to, details) { const a = store.get(id); if (!a || a.status !== from) return false; store.set(id, { ...a, status: to, ...details }); return true; },
  };
  const { executeApprovedWriteForTests } = await import("./service");
  return createApprovalEngine(repository, executeApprovedWriteForTests);
}

describe("demo mode gating of external writes", () => {
  const original = process.env.DAYPILOT_DEMO;
  beforeEach(() => { google.executeApprovedGoogleWrite.mockClear(); dbMock.task.create.mockClear(); });
  afterEach(() => { if (original === undefined) delete process.env.DAYPILOT_DEMO; else process.env.DAYPILOT_DEMO = original; });

  it("simulates Google writes in demo mode and never calls Google", async () => {
    process.env.DAYPILOT_DEMO = "true";
    const engine = await engineWithExecutor();
    const action = await engine.propose("send_email", { to: "a@b.co", subject: "s", body: "b" }, "why");
    const result = await engine.approve(action.id);
    expect(result.status).toBe("COMPLETED");
    expect(JSON.parse(result.result ?? "{}")).toMatchObject({ simulated: true, type: "gmail.send_email" });
    expect(google.executeApprovedGoogleWrite).not.toHaveBeenCalled();
  });

  it("calls the approval-gated Google writer in live mode", async () => {
    process.env.DAYPILOT_DEMO = "false";
    const engine = await engineWithExecutor();
    const action = await engine.propose("create_email_draft", { to: "a@b.co", subject: "s", body: "b" }, "why");
    await engine.approve(action.id);
    expect(google.executeApprovedGoogleWrite).toHaveBeenCalledWith(action.id);
  });

  it("creates local tasks in both modes without touching Google", async () => {
    process.env.DAYPILOT_DEMO = "false";
    const engine = await engineWithExecutor();
    const action = await engine.propose("create_task", { title: "Call the bank" }, "why");
    const result = await engine.approve(action.id);
    expect(result.status).toBe("COMPLETED");
    expect(dbMock.task.create).toHaveBeenCalledTimes(1);
    expect(google.executeApprovedGoogleWrite).not.toHaveBeenCalled();
  });
});
