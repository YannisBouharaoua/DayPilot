import { db } from "@/lib/db";
import { buildBriefSections, type BriefSection } from "@/lib/analysis/sections";
import { toMessageDTO, type ChatMessageDTO } from "@/lib/agent/chat";
import { demoDocumentFilter, demoItemFilter, demoPendingFilter } from "@/lib/runtime/mode";
import { serialize } from "@/lib/serialize";
import type { PendingActionStatus } from "@/generated/prisma/enums";

/**
 * Read models shared by the web pages and the public API, so both show the
 * same thing. Everything here is scoped by userId and hides demo fixtures
 * when demo mode is off.
 */
export type OverviewDTO = {
  sections: BriefSection[];
  kpis: { attention: number; openTasks: number; awaiting: number };
  lastBrief: ChatMessageDTO | null;
  awaiting: ReturnType<typeof serialize<Awaited<ReturnType<typeof listPending>>["items"]>>;
};

const statusBuckets: Record<"awaiting" | "inflight" | "history", PendingActionStatus[]> = {
  awaiting: ["PENDING_APPROVAL", "PROPOSED"],
  inflight: ["APPROVED", "EXECUTING"],
  history: ["COMPLETED", "REJECTED", "FAILED"],
};

export async function listPending(userId: string, options: { status?: keyof typeof statusBuckets | "all"; limit?: number; cursor?: string } = {}) {
  const { status = "all", limit = 50, cursor } = options;
  const rows = await db.pendingAction.findMany({
    where: { userId, ...demoPendingFilter(), ...(status === "all" ? {} : { status: { in: statusBuckets[status] } }) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items[items.length - 1]?.id ?? null : null };
}

export async function loadOverview(userId: string): Promise<OverviewDTO> {
  const [items, tasks, pending, lastBrief] = await Promise.all([
    db.actionItem.findMany({ where: { userId, ...demoItemFilter() }, orderBy: [{ requiresAction: "desc" }, { deadline: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 30 }),
    db.task.findMany({ where: { userId, status: { not: "DONE" } }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 30 }),
    db.pendingAction.findMany({ where: { userId, ...demoPendingFilter() }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.chatMessage.findFirst({ where: { role: "assistant", kind: "brief", conversation: { userId } }, orderBy: { createdAt: "desc" } }),
  ]);
  // Calendar is read during a brief, not on page load, so this view never blocks on Google.
  const sections = buildBriefSections({ items, tasks, events: [], pending });
  const awaiting = pending.filter((action) => action.status === "PENDING_APPROVAL");
  return {
    sections,
    kpis: { attention: sections.find((section) => section.id === "attention")?.items.length ?? 0, openTasks: tasks.length, awaiting: awaiting.length },
    lastBrief: lastBrief ? toMessageDTO(lastBrief) : null,
    awaiting: serialize(awaiting),
  };
}

export async function listTasks(userId: string) {
  return db.task.findMany({ where: { userId }, orderBy: [{ status: "asc" }, { dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] });
}

export async function listInboxItems(userId: string) {
  return db.actionItem.findMany({ where: { userId, sourceType: "email", ...demoItemFilter() }, orderBy: { createdAt: "desc" } });
}

export async function listDocuments(userId: string) {
  const [documents, items] = await Promise.all([
    db.document.findMany({ where: { userId, ...demoDocumentFilter() }, orderBy: { createdAt: "desc" }, select: { id: true, filename: true, createdAt: true, extractedText: true } }),
    db.actionItem.findMany({ where: { userId, sourceType: "document", ...demoItemFilter() }, orderBy: { createdAt: "desc" } }),
  ]);
  return { documents: documents.map((document) => ({ ...document, excerpt: document.extractedText.slice(0, 280), extractedText: undefined })), items };
}
