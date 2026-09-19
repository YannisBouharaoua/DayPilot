import { db } from "@/lib/db";
import type { ConnectionErrorCode, ConnectionPatch, ConnectionState, ConnectionStatus, ConnectionStore, RateLimitsSummary, ThreadCleanup } from "./account-manager";

function toState(row: { userId: string; status: string; accountEmail: string | null; accountType: string | null; planType: string | null; lastRateLimits: string | null; lastError: string | null; connectedAt: Date | null; updatedAt: Date }): ConnectionState {
  let rateLimits: RateLimitsSummary | null = null;
  try { rateLimits = row.lastRateLimits ? (JSON.parse(row.lastRateLimits) as RateLimitsSummary) : null; } catch { rateLimits = null; }
  return {
    userId: row.userId, status: row.status as ConnectionStatus, accountEmail: row.accountEmail, accountType: row.accountType, planType: row.planType,
    rateLimits, lastError: (row.lastError as ConnectionErrorCode | null) ?? null, connectedAt: row.connectedAt?.toISOString() ?? null, updatedAt: row.updatedAt.toISOString(),
  };
}

/** Prisma-backed store of the non-secret connection state. */
export const prismaConnectionStore: ConnectionStore = {
  async get(userId) {
    const row = await db.chatGptConnection.findUnique({ where: { userId } });
    return row ? toState(row) : null;
  },
  async upsert(userId, patch: ConnectionPatch) {
    const data = {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.accountEmail !== undefined ? { accountEmail: patch.accountEmail } : {}),
      ...(patch.accountType !== undefined ? { accountType: patch.accountType } : {}),
      ...(patch.planType !== undefined ? { planType: patch.planType } : {}),
      ...(patch.rateLimits !== undefined ? { lastRateLimits: patch.rateLimits ? JSON.stringify(patch.rateLimits) : null } : {}),
      ...(patch.lastError !== undefined ? { lastError: patch.lastError } : {}),
      ...(patch.connectedAt !== undefined ? { connectedAt: patch.connectedAt ? new Date(patch.connectedAt) : null } : {}),
    };
    const row = await db.chatGptConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return toState(row);
  },
};

/** After a disconnect the Codex threads are gone: forget them so conversations start fresh threads next time. */
export const prismaThreadCleanup: ThreadCleanup = {
  async clearThreads(userId) {
    await db.conversation.updateMany({ where: { userId, threadId: { not: null } }, data: { threadId: null } });
    await db.agentSession.deleteMany({ where: { userId } });
  },
};
