import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const processed = new Set<string>();
  const items = new Map<string, unknown>();
  return { processed, items };
});
vi.mock("@/lib/db", () => ({ db: {
  processedSource: {
    findUnique: async ({ where }: { where: { userId_sourceType_sourceId: { userId: string; sourceType: string; sourceId: string } } }) => fake.processed.has(`${where.userId_sourceType_sourceId.userId}:${where.userId_sourceType_sourceId.sourceType}:${where.userId_sourceType_sourceId.sourceId}`) ? {} : null,
    upsert: async ({ create }: { create: { userId: string; sourceType: string; sourceId: string } }) => { fake.processed.add(`${create.userId}:${create.sourceType}:${create.sourceId}`); },
  },
  actionItem: {
    findUnique: async ({ where }: { where: { userId_sourceType_sourceId: { userId: string; sourceType: string; sourceId: string } } }) => fake.items.get(`${where.userId_sourceType_sourceId.userId}:${where.userId_sourceType_sourceId.sourceType}:${where.userId_sourceType_sourceId.sourceId}`) ?? null,
    upsert: async ({ create }: { create: { userId: string; sourceType: string; sourceId: string } }) => { fake.items.set(`${create.userId}:${create.sourceType}:${create.sourceId}`, create); return create; },
  },
} }));

import { saveAnalysis } from "./process";

const analysis = { requiresAction: true, category: "reply", summary: "Reply requested", action: "Reply", deadline: "2026-09-18", priority: "high", reason: "Explicit request" };

describe("source processing", () => {
  beforeEach(() => { fake.processed.clear(); fake.items.clear(); });
  it("does not generate a duplicate ActionItem for the same email", async () => {
    await saveAnalysis("local", "email", "message-1", analysis);
    await saveAnalysis("local", "email", "message-1", analysis);
    expect(fake.items.size).toBe(1);
  });
  it("ignores an informational newsletter", async () => {
    await saveAnalysis("local", "email", "newsletter-1", { ...analysis, requiresAction: false, category: "informational", deadline: null, action: null });
    expect(fake.items.size).toBe(0);
    expect(fake.processed.has("local:email:newsletter-1")).toBe(true);
  });
});
