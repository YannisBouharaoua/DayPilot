import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { prismaActionRepository } from "@/lib/actions/repository";
import { resetDatabase } from "./helpers";

describe("PendingAction repository on PostgreSQL", () => {
  beforeEach(resetDatabase);
  afterAll(() => db.$disconnect());

  it("lets exactly one concurrent transition win", async () => {
    const action = await prismaActionRepository.create({ userId: "local", toolName: "create_task", arguments: JSON.stringify({ title: "x" }), explanation: "why", status: "PENDING_APPROVAL", requestedBy: "agent", sourceRef: null });
    const results = await Promise.all(Array.from({ length: 8 }, () => prismaActionRepository.transition(action.id, "PENDING_APPROVAL", "APPROVED", { decidedAt: new Date() })));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await prismaActionRepository.get(action.id))?.status).toBe("APPROVED");
  });

  it("stores enums, JSON strings and timestamps round-trip", async () => {
    const decidedAt = new Date("2026-09-19T10:40:04.461Z");
    const created = await db.pendingAction.create({ data: { userId: "local", toolName: "send_email", arguments: JSON.stringify({ to: "a@b.co", subject: "é ✓" }), explanation: "e", status: "REJECTED", decidedAt, sourceRef: JSON.stringify({ type: "email", id: "demo-1" }) } });
    const row = await db.pendingAction.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.status).toBe("REJECTED");
    expect(JSON.parse(row.arguments)).toEqual({ to: "a@b.co", subject: "é ✓" });
    expect(row.decidedAt?.getTime()).toBe(decidedAt.getTime());
  });
});
