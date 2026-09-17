import { db } from "@/lib/db";
import { analysisSchema, type Analysis } from "./classification";

export async function saveAnalysis(sourceType: string, sourceId: string, result: unknown) {
  const analysis: Analysis = analysisSchema.parse(result);
  const existing = await db.processedSource.findUnique({ where: { sourceType_sourceId: { sourceType, sourceId } } });
  if (existing) return db.actionItem.findUnique({ where: { sourceType_sourceId: { sourceType, sourceId } } });
  const shouldStore = analysis.requiresAction || analysis.category === "payment";
  const item = shouldStore ? await db.actionItem.upsert({
    where: { sourceType_sourceId: { sourceType, sourceId } },
    update: {},
    create: {
      sourceType, sourceId, summary: analysis.summary, reason: analysis.reason, category: analysis.category,
      action: analysis.action, priority: analysis.priority.toUpperCase() as "LOW" | "MEDIUM" | "HIGH",
      deadline: analysis.deadline ? new Date(`${analysis.deadline}T00:00:00.000Z`) : null,
      requiresAction: analysis.requiresAction, suggestedAction: analysis.action,
    },
  }) : null;
  await db.processedSource.upsert({ where: { sourceType_sourceId: { sourceType, sourceId } }, update: {}, create: { sourceType, sourceId } });
  return item;
}
