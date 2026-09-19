import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";

/** Neon-only observations: connectivity through the pooled endpoint and cold/warm query latency. */
describe("Neon branch", () => {
  afterAll(() => db.$disconnect());

  it("answers through the pooled endpoint and reports latency", async () => {
    const t0 = Date.now(); await db.$queryRawUnsafe("SELECT 1"); const first = Date.now() - t0;
    const t1 = Date.now(); await db.user.count(); const warm = Date.now() - t1;
    console.log(`[test:neon] first query ${first} ms (includes compute wake-up if suspended), warm query ${warm} ms`);
    expect(warm).toBeLessThan(5_000);
  });
});
