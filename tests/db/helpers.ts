import { db } from "@/lib/db";

/** Empties every application table (FK order handled by CASCADE) and recreates the local owner. */
export async function resetDatabase() {
  await db.$executeRawUnsafe(`TRUNCATE TABLE "User", "Task", "ActionItem", "PendingAction", "Document", "ProcessedSource", "GoogleConnection", "AgentSession", "Conversation", "ChatMessage", "Device", "ChatGptConnection" CASCADE`);
  await db.user.create({ data: { id: "local", name: "Test owner" } });
}
