// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Overview } from "./overview";
import { buildBriefSections } from "@/lib/analysis/sections";
import type { Pending } from "@/components/ui/types";

const pending: Pending = {
  id: "p1", toolName: "create_email_draft", arguments: JSON.stringify({ to: "me@example.com", subject: "Test IRO", body: "b" }), explanation: "why",
  status: "PENDING_APPROVAL", requestedBy: "agent", sourceRef: null, createdAt: new Date().toISOString(),
  decidedAt: null, executedAt: null, completedAt: null, error: null, result: null,
};

describe("Overview approvals entry points", () => {
  afterEach(cleanup);

  it("makes the Awaiting approval stat a link to /approvals and offers Review action per pending action", () => {
    const sections = buildBriefSections({ items: [], tasks: [], events: [] });
    render(<Overview sections={sections} pending={[pending, { ...pending, id: "p2", status: "REJECTED" }]} openTasks={0} lastBrief={null}/>);
    const stat = screen.getByRole("link", { name: /1 awaiting approval/i });
    expect(stat.getAttribute("href")).toBe("/approvals");
    expect(stat.textContent).toContain("Review approvals");
    const review = screen.getByRole("link", { name: /review create gmail draft/i });
    expect(review.getAttribute("href")).toBe("/approvals?action=p1");
    expect(screen.getByText("Test IRO → me@example.com")).toBeTruthy();
    expect(screen.getByText("No brief yet")).toBeTruthy();
  });
});
