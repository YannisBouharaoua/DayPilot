import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { listPending, listTasks } from "@/lib/api/loaders";
import { resetDatabase } from "./helpers";

describe("nullable date ordering (decision: nulls last)", () => {
  beforeEach(resetDatabase);
  afterAll(() => db.$disconnect());

  it("puts tasks with a due date before tasks without one", async () => {
    await db.task.createMany({ data: [
      { id: "no-date", userId: "local", title: "no date", createdAt: new Date("2026-09-19T12:00:00Z"), updatedAt: new Date() },
      { id: "later", userId: "local", title: "later", dueAt: new Date("2026-09-25T00:00:00Z"), createdAt: new Date("2026-09-19T11:00:00Z"), updatedAt: new Date() },
      { id: "soon", userId: "local", title: "soon", dueAt: new Date("2026-09-20T00:00:00Z"), createdAt: new Date("2026-09-19T10:00:00Z"), updatedAt: new Date() },
    ] });
    expect((await listTasks("local")).map((t) => t.id)).toEqual(["soon", "later", "no-date"]);
  });

  it("hides demo proposals outside demo mode with a case-sensitive JSON LIKE", async () => {
    await db.pendingAction.createMany({ data: [
      { id: "real", userId: "local", toolName: "create_task", arguments: "{}", explanation: "e", sourceRef: JSON.stringify({ type: "email", id: "abc" }) },
      { id: "demo", userId: "local", toolName: "create_task", arguments: "{}", explanation: "e", sourceRef: JSON.stringify({ type: "email", id: "demo-1" }) },
      { id: "none", userId: "local", toolName: "create_task", arguments: "{}", explanation: "e" },
    ] });
    expect((await listPending("local")).items.map((p) => p.id).sort()).toEqual(["none", "real"]);
  });
});
