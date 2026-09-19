// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApprovalCard } from "./approval-card";
import type { Pending } from "@/components/ui/types";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), useSearchParams: () => new URLSearchParams() }));

function pending(overrides: Partial<Pending> = {}): Pending {
  return {
    id: "act-1", toolName: "create_email_draft", arguments: JSON.stringify({ to: "me@example.com", subject: "Test IRO", body: "Hello" }),
    explanation: "You asked for a draft", status: "PENDING_APPROVAL", requestedBy: "agent", sourceRef: null,
    createdAt: new Date().toISOString(), decidedAt: null, executedAt: null, completedAt: null, error: null, result: null, ...overrides,
  };
}

type Deferred = { resolve: (value: unknown) => void };
function mockFetch(status = 200, body: (url: string) => object = () => ({}), hold?: Deferred[]) {
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? "GET" });
    if (hold) await new Promise((resolve) => hold.push({ resolve }));
    return new Response(JSON.stringify(body(url)), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

describe("ApprovalCard controls", () => {
  beforeEach(() => { refresh.mockClear(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("shows Reject and Create draft for a pending gmail.create_draft", () => {
    render(<ApprovalCard action={pending()}/>);
    expect(screen.getByRole("button", { name: /reject/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^create draft$/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Create Gmail draft" })).toBeTruthy();
    expect(screen.getByText("me@example.com")).toBeTruthy();
    expect(screen.getByText("Test IRO")).toBeTruthy();
  });

  it.each([
    ["send_email", /approve & send/i, { to: "a@b.co", subject: "s", body: "b" }],
    ["create_calendar_event", /^create event$/i, { title: "Standup", start: "2026-09-19T09:00:00.000Z", end: "2026-09-19T09:30:00.000Z" }],
    ["update_calendar_event", /^update event$/i, { eventId: "evt", title: "Moved" }],
    ["delete_calendar_event", /^delete event$/i, { eventId: "evt", title: "Old" }],
    ["create_task", /^create task$/i, { title: "Call bank" }],
  ])("labels the approve button for %s", (toolName, label, args) => {
    render(<ApprovalCard action={pending({ toolName, arguments: JSON.stringify(args) })}/>);
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
    expect(screen.getByRole("button", { name: /reject/i })).toBeTruthy();
  });

  it.each(["REJECTED", "COMPLETED", "FAILED", "APPROVED", "EXECUTING"] as const)("shows no approve or reject controls when status is %s", (status) => {
    render(<ApprovalCard action={pending({ status, error: status === "FAILED" ? "Gmail quota" : null })}/>);
    expect(screen.queryByRole("button", { name: /create draft/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /reject/i })).toBeNull();
    // Policy: failed writes are never retried automatically and have no Retry control.
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
    if (status === "REJECTED") expect(screen.getAllByText("Rejected").length).toBeGreaterThan(0);
  });

  it("calls POST /api/actions/:id/approve and reflects the server result", async () => {
    const calls = mockFetch(200, () => pending({ status: "COMPLETED", result: '{"id":"draft"}' }));
    const onChanged = vi.fn();
    render(<ApprovalCard action={pending()} onChanged={onChanged}/>);
    fireEvent.click(screen.getByRole("button", { name: /^create draft$/i }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(calls).toEqual([{ url: "/api/v1/approvals/act-1/approve", method: "POST" }]);
    expect(onChanged.mock.calls[0][0].status).toBe("COMPLETED");
    expect(refresh).toHaveBeenCalled();
  });

  it("calls POST /api/actions/:id/reject", async () => {
    const calls = mockFetch(200, () => pending({ status: "REJECTED" }));
    const onChanged = vi.fn();
    render(<ApprovalCard action={pending()} onChanged={onChanged}/>);
    fireEvent.click(screen.getByRole("button", { name: /reject/i }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: "REJECTED" })));
    expect(calls).toEqual([{ url: "/api/v1/approvals/act-1/reject", method: "POST" }]);
  });

  it("shows the execution label, disables both buttons, and ignores a double click", async () => {
    const hold: Deferred[] = [];
    const calls = mockFetch(200, () => pending({ status: "COMPLETED" }), hold);
    render(<ApprovalCard action={pending()}/>);
    const approve = screen.getByRole("button", { name: /^create draft$/i });
    fireEvent.click(approve);
    fireEvent.click(approve);
    fireEvent.click(screen.getByRole("button", { name: /reject/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /creating draft…/i })).toBeTruthy());
    expect((screen.getByRole("button", { name: /creating draft…/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /reject/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls).toHaveLength(1);
    hold.forEach((deferred) => deferred.resolve(null));
  });

  it("does not simulate success: a server error keeps the controls and shows a friendly message", async () => {
    mockFetch(409, () => ({ error: "Only actions awaiting approval can be approved", code: "INVALID_STATE", retryable: false }));
    render(<ApprovalCard action={pending()}/>);
    fireEvent.click(screen.getByRole("button", { name: /^create draft$/i }));
    await waitFor(() => expect(screen.getByText("Only actions awaiting approval can be approved")).toBeTruthy());
    expect(screen.getByRole("button", { name: /^create draft$/i })).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("keeps the Approve & send button visible and confirms in a dialog before sending", async () => {
    const calls = mockFetch(200, () => pending({ toolName: "send_email", status: "COMPLETED" }));
    render(<ApprovalCard action={pending({ toolName: "send_email" })}/>);
    fireEvent.click(screen.getByRole("button", { name: /approve & send/i }));
    expect(calls).toHaveLength(0);
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Send this email?");
    expect(dialog.textContent).toContain("me@example.com");
    fireEvent.click(screen.getByRole("button", { name: /^send email$/i }));
    await waitFor(() => expect(calls).toEqual([{ url: "/api/v1/approvals/act-1/approve", method: "POST" }]));
  });

  it("offers Send instead on a draft: creates a send_email proposal via /api/actions/prepare without sending", async () => {
    const push = vi.fn();
    const calls: Array<{ url: string; body: unknown }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(pending({ id: "send-1", toolName: "send_email" })), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    const navigation = await import("next/navigation");
    vi.spyOn(navigation, "useRouter").mockReturnValue({ refresh, push } as unknown as ReturnType<typeof navigation.useRouter>);
    render(<ApprovalCard action={pending()}/>);
    fireEvent.click(screen.getByRole("button", { name: /send instead/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/approvals?action=send-1"));
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/v1/approvals");
    expect(calls[0].body).toMatchObject({ toolName: "send_email", arguments: { to: "me@example.com", subject: "Test IRO" } });
  });

  it("cancels the confirmation without calling the server", () => {
    const calls = mockFetch();
    render(<ApprovalCard action={pending({ toolName: "delete_calendar_event", arguments: JSON.stringify({ eventId: "e1", title: "Old" }) })}/>);
    fireEvent.click(screen.getByRole("button", { name: /^delete event$/i }));
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
