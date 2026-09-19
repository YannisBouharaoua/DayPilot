// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ApprovalsBoard } from "./approvals-board";
import type { Pending } from "@/components/ui/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), useSearchParams: () => new URLSearchParams("action=b") }));

const base = (id: string, overrides: Partial<Pending> = {}): Pending => ({
  id, toolName: "create_email_draft", arguments: JSON.stringify({ to: "x@y.z", subject: id, body: "b" }), explanation: "why",
  status: "PENDING_APPROVAL", requestedBy: "agent", sourceRef: null, createdAt: new Date().toISOString(),
  decidedAt: null, executedAt: null, completedAt: null, error: null, result: null, ...overrides,
});

describe("ApprovalsBoard", () => {
  afterEach(cleanup);

  it("lists every pending action with Reject + an explicit approve button, and highlights ?action=", () => {
    render(<ApprovalsBoard actions={[base("a"), base("b", { toolName: "send_email" }), base("c", { status: "REJECTED" }), base("d", { status: "COMPLETED" })]}/>);
    expect(screen.getAllByRole("button", { name: /reject/i })).toHaveLength(2);
    expect(screen.getByRole("button", { name: /^create draft$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /approve & send/i })).toBeTruthy();
    expect(document.querySelector('[data-action-id="b"]')?.classList.contains("highlighted")).toBe(true);
    expect(document.querySelector('[data-action-id="a"]')?.classList.contains("highlighted")).toBe(false);
    expect(screen.getAllByText("Rejected").length).toBeGreaterThan(0);
  });

  it("shows the empty state only when nothing is pending", () => {
    render(<ApprovalsBoard actions={[base("c", { status: "REJECTED" })]}/>);
    expect(screen.getByText("No approvals waiting")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /create draft/i })).toBeNull();
  });
});
