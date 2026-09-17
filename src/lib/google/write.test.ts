import { describe, expect, it, vi } from "vitest";
import { makeApprovedGoogleWriter } from "./write";
import type { StoredAction } from "@/lib/actions/engine";

const base: StoredAction = {
  id: "action-1", toolName: "create_email_draft",
  arguments: JSON.stringify({ to: "person@example.com", subject: "Hello", body: "Reply" }),
  explanation: "A reply was requested", status: "PENDING", result: null, error: null,
};

describe("Google write boundary", () => {
  it("does not call a Google API for pending or rejected actions", async () => {
    const createDraft = vi.fn(async () => ({ id: "draft" }));
    let status: StoredAction["status"] = "PENDING";
    const write = makeApprovedGoogleWriter({ getAction: async () => ({ ...base, status }), createDraft, createEvent: vi.fn() });
    await expect(write(base.id)).rejects.toThrow("approved");
    status = "REJECTED";
    await expect(write(base.id)).rejects.toThrow("approved");
    expect(createDraft).not.toHaveBeenCalled();
  });

  it("uses validated persisted arguments after the approval claim", async () => {
    const createDraft = vi.fn(async () => ({ id: "draft" }));
    const write = makeApprovedGoogleWriter({ getAction: async () => ({ ...base, status: "EXECUTING" }), createDraft, createEvent: vi.fn() });
    await write(base.id);
    expect(createDraft).toHaveBeenCalledWith({ to: "person@example.com", subject: "Hello", body: "Reply" });
  });
});
