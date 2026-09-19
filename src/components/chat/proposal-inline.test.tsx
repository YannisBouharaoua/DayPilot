// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProposalInline } from "./proposal-inline";
import type { Pending } from "@/components/ui/types";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const draft: Pending = {
  id: "draft-1", toolName: "create_email_draft", arguments: JSON.stringify({ to: "me@example.com", subject: "Test IRO", body: "Hello there" }),
  explanation: "why", status: "PENDING_APPROVAL", requestedBy: "agent", sourceRef: null, createdAt: new Date().toISOString(),
  decidedAt: null, executedAt: null, completedAt: null, error: null, result: null,
};

function mockFetch() {
  const calls: Array<{ url: string; body: unknown }> = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    const payload = url.endsWith("/api/v1/approvals") ? { ...draft, id: "send-1", toolName: "send_email", requestedBy: "user" }
      : url.includes("/send-1/approve") ? { ...draft, id: "send-1", toolName: "send_email", status: "COMPLETED", result: '{"id":"msg"}' }
      : { ...draft, status: "REJECTED" };
    return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

describe("ProposalInline: send a draft directly from the chat", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("confirms with the full message, then proposes send_email as the user, approves it and retires the draft", async () => {
    const calls = mockFetch();
    const onChanged = vi.fn();
    render(<ProposalInline action={draft} onChanged={onChanged}/>);
    expect(screen.getByRole("button", { name: /save draft/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^send email$/i }));
    expect(calls).toHaveLength(0);
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Send this email?");
    expect(dialog.textContent).toContain("Hello there");
    fireEvent.click(screen.getAllByRole("button", { name: /^send email$/i }).at(-1)!);
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls.map((call) => call.url)).toEqual(["/api/v1/approvals", "/api/v1/approvals/send-1/approve", "/api/v1/approvals/draft-1/reject"]);
    expect(calls[0].body).toMatchObject({ toolName: "send_email", arguments: { to: "me@example.com", subject: "Test IRO", body: "Hello there" } });
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: "draft-1", status: "REJECTED" }));
    expect(screen.getByText("Email sent from your Gmail account.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("cancelling the confirmation sends nothing", () => {
    const calls = mockFetch();
    render(<ProposalInline action={draft}/>);
    fireEvent.click(screen.getByRole("button", { name: /^send email$/i }));
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
