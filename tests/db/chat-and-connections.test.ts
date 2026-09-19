import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { currentConversation, listMessages, newConversation } from "@/lib/agent/chat";
import { prismaConnectionStore, prismaThreadCleanup } from "@/lib/codex/connection-store";
import { resetDatabase } from "./helpers";

describe("chat persistence and ChatGPT connection state on PostgreSQL", () => {
  beforeEach(resetDatabase);
  afterAll(() => db.$disconnect());

  it("keeps the newest conversation current and orders messages by time", async () => {
    const first = await newConversation("local");
    await db.chatMessage.create({ data: { conversationId: first.id, role: "user", content: "a" } });
    const second = await newConversation("local");
    expect((await currentConversation("local")).id).toBe(second.id);
    await db.chatMessage.create({ data: { conversationId: first.id, role: "assistant", content: "b", meta: JSON.stringify({ activity: ["x"] }) } });
    expect((await listMessages("local", first.id)).map((m) => [m.role, m.content, m.meta])).toEqual([["user", "a", {}], ["assistant", "b", { activity: ["x"] }]]);
    expect(await listMessages("someone-else", first.id)).toEqual([]);
  });

  it("round-trips rate limits and clears Codex thread references on disconnect", async () => {
    await prismaConnectionStore.upsert("local", { status: "connected", planType: "free", rateLimits: { planType: "free", limitId: null, limitName: null, primary: { usedPercent: 42, windowDurationMins: 300, resetsAt: null }, secondary: null, credits: null, ordinaryUsageAllowed: true } });
    const row = await prismaConnectionStore.get("local");
    expect(row?.status).toBe("connected");
    expect(row?.rateLimits?.primary?.usedPercent).toBe(42);
    const conversation = await db.conversation.create({ data: { userId: "local", threadId: "thread-1" } });
    await db.agentSession.create({ data: { userId: "local", threadId: "thread-2" } });
    await prismaThreadCleanup.clearThreads("local");
    expect((await db.conversation.findUniqueOrThrow({ where: { id: conversation.id } })).threadId).toBeNull();
    expect(await db.agentSession.findUnique({ where: { userId: "local" } })).toBeNull();
  });
});
