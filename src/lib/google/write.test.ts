import { describe, expect, it, vi } from "vitest";
import { makeApprovedGoogleWriter, type GoogleWriteDependencies } from "./write";
import type { ActionStatus, StoredAction } from "@/lib/actions/engine";

const base: StoredAction = {
  id: "action-1", userId: "local", toolName: "create_email_draft",
  arguments: JSON.stringify({ to: "person@example.com", subject: "Hello", body: "Reply" }),
  explanation: "A reply was requested", status: "PENDING_APPROVAL", requestedBy: "agent", sourceRef: null,
  createdAt: new Date(), decidedAt: null, executedAt: null, completedAt: null, result: null, error: null,
};

function deps(status: () => ActionStatus, overrides: Partial<StoredAction> = {}) {
  const mocks = {
    createDraft: vi.fn(async () => ({ id: "draft" })),
    sendEmail: vi.fn(async () => ({ id: "sent" })),
    createEvent: vi.fn(async () => ({ id: "event" })),
    updateEvent: vi.fn(async () => ({ id: "event" })),
    deleteEvent: vi.fn(async () => ({ deleted: true })),
  };
  const dependencies: GoogleWriteDependencies = { getAction: async () => ({ ...base, ...overrides, status: status() }), ...mocks };
  return { write: makeApprovedGoogleWriter(dependencies), mocks };
}

describe("Google write boundary", () => {
  it("does not call any Google API unless the action is in EXECUTING state", async () => {
    for (const status of ["PROPOSED", "PENDING_APPROVAL", "APPROVED", "REJECTED", "COMPLETED", "FAILED"] as ActionStatus[]) {
      const { write, mocks } = deps(() => status, { toolName: "send_email" });
      await expect(write(base.id)).rejects.toThrow(/approved, claimed/);
      for (const mock of Object.values(mocks)) expect(mock).not.toHaveBeenCalled();
    }
  });

  it("refuses unknown actions", async () => {
    const write = makeApprovedGoogleWriter({ getAction: async () => null, createDraft: vi.fn(), sendEmail: vi.fn(), createEvent: vi.fn(), updateEvent: vi.fn(), deleteEvent: vi.fn() });
    await expect(write("missing")).rejects.toThrow();
  });

  it("uses validated persisted arguments after the approval claim", async () => {
    const { write, mocks } = deps(() => "EXECUTING");
    await write(base.id);
    expect(mocks.createDraft).toHaveBeenCalledWith({ to: "person@example.com", subject: "Hello", body: "Reply" }, "local");
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("routes send_email to send, never to draft", async () => {
    const { write, mocks } = deps(() => "EXECUTING", { toolName: "send_email" });
    await write(base.id);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.createDraft).not.toHaveBeenCalled();
  });

  it("re-validates stored arguments before writing", async () => {
    const { write, mocks } = deps(() => "EXECUTING", { arguments: JSON.stringify({ to: "not-an-email", subject: "x", body: "y" }) });
    await expect(write(base.id)).rejects.toThrow();
    expect(mocks.createDraft).not.toHaveBeenCalled();
  });
});
