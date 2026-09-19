import { describe, expect, it, vi } from "vitest";
import { allowedTransitions, canTransition, createApprovalEngine, type ActionRepository, type StoredAction } from "./engine";

function fixture(executeImpl?: () => Promise<unknown>) {
  const actions = new Map<string, StoredAction>();
  const execute = vi.fn(executeImpl ?? (async () => ({ id: "external-draft" })));
  const repository: ActionRepository = {
    async create(input) {
      const action: StoredAction = {
        id: String(actions.size + 1), ...input, createdAt: new Date(), decidedAt: null, executedAt: null, completedAt: null, result: null, error: null,
      };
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
      actions.set(id, { ...action, status: to, result: details?.result ?? action.result, error: details?.error ?? action.error, decidedAt: details?.decidedAt ?? action.decidedAt, executedAt: details?.executedAt ?? action.executedAt, completedAt: details?.completedAt ?? action.completedAt });
      return true;
    },
  };
  return { engine: createApprovalEngine(repository, execute), execute, actions };
}

const draft = { to: "person@example.com", subject: "Availability", body: "I can attend." };

describe("approval state machine", () => {
  it("only allows the documented transitions", () => {
    expect(allowedTransitions.PROPOSED).toEqual(["PENDING_APPROVAL"]);
    expect(allowedTransitions.PENDING_APPROVAL).toEqual(["APPROVED", "REJECTED"]);
    expect(allowedTransitions.APPROVED).toEqual(["EXECUTING"]);
    expect(allowedTransitions.EXECUTING).toEqual(["COMPLETED", "FAILED"]);
    expect(canTransition("PENDING_APPROVAL", "EXECUTING")).toBe(false);
    expect(canTransition("REJECTED", "APPROVED")).toBe(false);
    expect(canTransition("COMPLETED", "EXECUTING")).toBe(false);
  });

  it("creates proposals in PENDING_APPROVAL with agent attribution", async () => {
    const { engine } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    expect(action.status).toBe("PENDING_APPROVAL");
    expect(action.requestedBy).toBe("agent");
    expect(action.decidedAt).toBeNull();
  });

  it("validates tool arguments before persistence", async () => {
    const { engine, actions } = fixture();
    await expect(engine.propose("create_email_draft", { ...draft, to: "invalid" }, "Reply")).rejects.toThrow();
    await expect(engine.propose("create_calendar_event", { title: "Meeting", start: "2026-09-18T10:00:00Z", end: "2026-09-18T09:00:00Z" }, "Schedule")).rejects.toThrow();
    await expect(engine.propose("send_email", { ...draft, extra: "field" }, "Send")).rejects.toThrow();
    expect(actions.size).toBe(0);
  });
});

describe("INVARIANT: a write never executes without an approved pending action", () => {
  it("does not execute on proposal, and refuses execution before approval", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("send_email", draft, "User asked to send");
    expect(execute).not.toHaveBeenCalled();
    await expect(engine.executeApproved(action.id)).rejects.toThrow(/approved/);
    expect(execute).not.toHaveBeenCalled();
  });

  it("executes exactly once after explicit approval and records completion", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("send_email", draft, "User asked to send");
    const result = await engine.approve(action.id);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("COMPLETED");
    expect(result.decidedAt).toBeInstanceOf(Date);
    expect(result.executedAt).toBeInstanceOf(Date);
    expect(result.completedAt).toBeInstanceOf(Date);
    expect(result.result).toContain("external-draft");
  });

  it("never executes a rejected action", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    const rejected = await engine.reject(action.id);
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.decidedAt).toBeInstanceOf(Date);
    await expect(engine.approve(action.id)).rejects.toThrow(/awaiting approval/);
    await expect(engine.executeApproved(action.id)).rejects.toThrow(/approved/);
    expect(execute).not.toHaveBeenCalled();
  });

  it("claims an approved action only once under concurrent approvals", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    await Promise.allSettled([engine.approve(action.id), engine.approve(action.id), engine.approve(action.id)]);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("cannot be executed or approved twice after completion", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_task", { title: "Follow up" }, "Requested");
    await engine.approve(action.id);
    await expect(engine.approve(action.id)).rejects.toThrow();
    await expect(engine.executeApproved(action.id)).rejects.toThrow();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("records failure with the error and does not retry automatically", async () => {
    const { engine, execute } = fixture(async () => { throw new Error("Gmail quota exceeded"); });
    const action = await engine.propose("send_email", draft, "User asked to send");
    const result = await engine.approve(action.id);
    expect(result.status).toBe("FAILED");
    expect(result.error).toBe("Gmail quota exceeded");
    expect(result.completedAt).toBeInstanceOf(Date);
    await expect(engine.approve(action.id)).rejects.toThrow();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("only edits actions that are still awaiting approval", async () => {
    const { engine } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply");
    const edited = await engine.edit(action.id, { ...draft, subject: "Re: Availability" });
    expect(JSON.parse(edited.arguments).subject).toBe("Re: Availability");
    await engine.approve(action.id);
    await expect(engine.edit(action.id, draft)).rejects.toThrow(/awaiting approval/);
  });

  it("scopes decisions to the owner: another user's action is reported as missing, never approved", async () => {
    const { engine, execute } = fixture();
    const action = await engine.propose("create_email_draft", draft, "Requested reply", { userId: "alice" });
    expect(action.userId).toBe("alice");
    await expect(engine.approve(action.id, { userId: "bob" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(engine.reject(action.id, { userId: "bob" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(execute).not.toHaveBeenCalled();
    const approved = await engine.approve(action.id, { userId: "alice" });
    expect(approved.status).toBe("COMPLETED");
  });
});
