import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const processed = new Set<string>();
  const items = new Map<string, unknown>();
  return { processed, items };
});
vi.mock("@/lib/db", () => ({ db: {
  processedSource: {
    findUnique: async ({ where }: { where: { sourceType_sourceId: { sourceType: string; sourceId: string } } }) => fake.processed.has(`${where.sourceType_sourceId.sourceType}:${where.sourceType_sourceId.sourceId}`) ? {} : null,
    upsert: async ({ create }: { create: { sourceType: string; sourceId: string } }) => { fake.processed.add(`${create.sourceType}:${create.sourceId}`); },
  },
  actionItem: {
    findUnique: async ({ where }: { where: { sourceType_sourceId: { sourceType: string; sourceId: string } } }) => fake.items.get(`${where.sourceType_sourceId.sourceType}:${where.sourceType_sourceId.sourceId}`) ?? null,
    upsert: async ({ create }: { create: { sourceType: string; sourceId: string } }) => { fake.items.set(`${create.sourceType}:${create.sourceId}`, create); return create; },
  },
} }));

import { saveAnalysis } from "./process";

const analysis = { requiresAction: true, category: "reply", summary: "Reply requested", action: "Reply", deadline: "2026-09-18", priority: "high", reason: "Explicit request" };

describe("source processing", () => {
  beforeEach(() => { fake.processed.clear(); fake.items.clear(); });
  it("does not generate a duplicate ActionItem for the same email", async () => {
    await saveAnalysis("email", "message-1", analysis);
    await saveAnalysis("email", "message-1", analysis);
    expect(fake.items.size).toBe(1);
  });
  it("ignores an informational newsletter", async () => {
    await saveAnalysis("email", "newsletter-1", { ...analysis, requiresAction: false, category: "informational", deadline: null, action: null });
    expect(fake.items.size).toBe(0);
    expect(fake.processed.has("email:newsletter-1")).toBe(true);
  });
});
