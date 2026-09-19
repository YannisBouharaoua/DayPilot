import { describe, expect, it } from "vitest";
import { pendingLocks, withLock } from "./locks";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("withLock", () => {
  it("serializes work on the same key and keeps other keys parallel", async () => {
    const order: string[] = [];
    const task = (key: string, name: string, ms: number) => withLock(key, async () => { order.push(`${name}:start`); await sleep(ms); order.push(`${name}:end`); return name; });
    const results = await Promise.all([task("conv-1", "a", 40), task("conv-1", "b", 5), task("conv-2", "c", 5)]);
    expect(results).toEqual(["a", "b", "c"]);
    expect(order.indexOf("a:end")).toBeLessThan(order.indexOf("b:start"));
    expect(order.indexOf("c:end")).toBeLessThan(order.indexOf("a:end"));
    expect(pendingLocks()).toBe(0);
  });

  it("a failure does not block the next holder", async () => {
    await expect(withLock("k", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    await expect(withLock("k", async () => "next")).resolves.toBe("next");
  });
});
