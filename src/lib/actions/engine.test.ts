import { describe, expect, it, vi } from "vitest";
import { createApprovalEngine, type ActionRepository, type StoredAction } from "./engine";

function fixture() {
  const actions = new Map<string, StoredAction>();
  const execute = vi.fn(async () => ({ id: "external-draft" }));
  const repository: ActionRepository = {
    async create(input) {
      const action: StoredAction = { id: String(actions.size + 1), ...input, status: "PENDING", result: null, error: null };
      actions.set(action.id, action);
      return action;
    },
    async get(id) { return actions.get(id) ?? null; },
    async replaceArguments(id, expected, argumentsJson) {
      const action = actions.get(id);
      if (!action || action.status !== expected) return false;
      actions.set(id, { ...action, arguments: argumentsJson });
      return true;
    },
    async transition(id, from, to, details) {
      const action = actions.get(id);
      if (!action || action.status !== from) return false;
      actions.set(id, { ...action, status: to, result: details?.result ?? action.result, error: details?.error ?? action.error });
      return true;
    },
  };
  return { engine: createApprovalEngine(repository, execute), execute, actions };
}

const draft = { to: "person@example.com", subject: "Availability", body: "I can attend." };

describe("approval engine", () => {
  it("validates tool arguments before persistence", async () => {
    const { engine, actions } = fixture();
    await expect(engine.propose("create_email_draft", { ...draft, to: "invalid" }, "Reply" )).rejects.toThrow();
    await expect(engine.propose("create_calendar_event", { title: "Meeting", start: "2026-09-18T10:00:00Z", end: "2026-09-18T09:00:00Z" }, "Schedule")).rejects.toThrow();
    expect(actions.size).toBe(0);
  });

  it("never invokes Google write before approval", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    expect(execute).not.toHaveBeenCalled();
    await expect(engine.executeApproved(action.id)).rejects.toThrow("approved");
    expect(execute).not.toHaveBeenCalled();
    const result = await engine.approve(action.id);
    expect(result.status).toBe("EXECUTED");
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("never executes a rejected action", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    await engine.reject(action.id);
    await expect(engine.approve(action.id)).rejects.toThrow("pending");
    await expect(engine.executeApproved(action.id)).rejects.toThrow("approved");
    expect(execute).not.toHaveBeenCalled();
  });

  it("claims an approved action only once", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    await Promise.allSettled([engine.approve(action.id), engine.approve(action.id)]);
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
