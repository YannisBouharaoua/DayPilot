import { db } from "@/lib/db";
import { analysisSchema, type Analysis } from "./classification";
import type { SourceReference } from "@/lib/sources/reference";

export type SourceMeta = Pick<SourceReference, "title" | "from" | "at" | "url">;

/**
 * Persists a validated analysis exactly once per source. Only sources that
 * require action (or informational payments worth knowing about) become
 * ActionItems; every source is recorded as processed so it is never
 * re-analyzed.
 */
export async function saveAnalysis(userId: string, sourceType: string, sourceId: string, result: unknown, source: SourceMeta = {}) {
  const analysis: Analysis = analysisSchema.parse(result);
  const key = { userId_sourceType_sourceId: { userId, sourceType, sourceId } };
  const existing = await db.processedSource.findUnique({ where: key });
  if (existing) return db.actionItem.findUnique({ where: key });
  const shouldStore = analysis.requiresAction || analysis.category === "payment";
  const item = shouldStore ? await db.actionItem.upsert({
    where: key,
    update: {},
    create: {
      userId, sourceType, sourceId, summary: analysis.summary, reason: analysis.reason, category: analysis.category,
      action: analysis.action, priority: analysis.priority.toUpperCase() as "LOW" | "MEDIUM" | "HIGH",
      deadline: analysis.deadline ? new Date(`${analysis.deadline}T00:00:00.000Z`) : null,
      requiresAction: analysis.requiresAction, suggestedAction: analysis.action,
      sourceTitle: source.title ?? null, sourceFrom: source.from ?? null,
      sourceAt: source.at ? new Date(source.at) : null, sourceUrl: source.url ?? null,
    },
  }) : null;
  await db.processedSource.upsert({ where: key, update: {}, create: { userId, sourceType, sourceId } });
  return item;
}
