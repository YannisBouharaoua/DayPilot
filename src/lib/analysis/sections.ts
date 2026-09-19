import { calendarSource, sourceFromItem, type SourceReference } from "@/lib/sources/reference";
import type { CalendarEvent } from "@/lib/tools/registry";

export type BriefSectionId = "attention" | "today" | "upcoming" | "fyi";
export type Importance = "LOW" | "MEDIUM" | "HIGH";

export type BriefItem = {
  id: string;
  section: BriefSectionId;
  kind: "source" | "task" | "event";
  category: string;
  title: string;
  summary: string;
  source: SourceReference;
  deadline: string | null;
  importance: Importance;
  requiresAction: boolean;
  suggestedAction: string | null;
  /** Set when the user can turn this item into a proposal with one click. */
  prepare: { toolName: "create_task"; arguments: { title: string; description?: string; dueAt?: string; priority?: Importance } } | null;
  /** Id of a live proposal already created from this item, so the UI offers "review" instead of a duplicate "prepare". */
  proposalId: string | null;
};

export type BriefSection = { id: BriefSectionId; title: string; subtitle: string; items: BriefItem[] };

export type SectionInputs = {
  items: Array<{ id: string; summary: string; reason: string; category: string; priority: Importance; deadline: Date | string | null; sourceType: string; sourceId: string; requiresAction: boolean; suggestedAction: string | null; sourceTitle?: string | null; sourceFrom?: string | null; sourceAt?: Date | string | null; sourceUrl?: string | null }>;
  tasks: Array<{ id: string; title: string; description: string | null; status: string; priority: string; dueAt: Date | string | null }>;
  events: CalendarEvent[];
  /** Existing proposals, used to detect items that already have one. */
  pending?: Array<{ id: string; toolName: string; status: string; sourceRef: string | null }>;
  now?: Date;
};

const sectionMeta: Record<BriefSectionId, { title: string; subtitle: string }> = {
  attention: { title: "Needs attention", subtitle: "Explicit requests and deadlines that are waiting on you." },
  today: { title: "Today", subtitle: "What is already on your calendar." },
  upcoming: { title: "Upcoming", subtitle: "Later this week and beyond." },
  fyi: { title: "FYI", subtitle: "Worth knowing, nothing to do." },
};

function iso(value: Date | string | null | undefined) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function endOfLocalDay(now: Date) {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return end;
}

/**
 * Groups grounded data into the four brief sections. This is deterministic
 * and runs on real records only: the model never adds items here.
 */
export function buildBriefSections(input: SectionInputs): BriefSection[] {
  const now = input.now ?? new Date();
  const dayEnd = endOfLocalDay(now);
  const items: BriefItem[] = [];
  const liveProposals = (input.pending ?? []).filter((action) => action.status !== "REJECTED" && action.status !== "FAILED");
  const proposalFor = (sourceId: string) => liveProposals.find((action) => action.toolName === "create_task" && action.sourceRef?.includes(`"id":${JSON.stringify(sourceId)}`))?.id ?? null;

  for (const item of input.items) {
    const deadline = iso(item.deadline);
    const source = sourceFromItem(item);
    const base = {
      id: `item:${item.id}`, kind: "source" as const, category: item.category, title: item.summary, summary: item.reason,
      source, deadline, importance: item.priority, requiresAction: item.requiresAction, suggestedAction: item.suggestedAction,
    };
    if (item.requiresAction) {
      items.push({ ...base, section: "attention", proposalId: proposalFor(item.sourceId), prepare: { toolName: "create_task", arguments: {
        title: item.suggestedAction ?? item.summary, description: item.reason, ...(deadline ? { dueAt: deadline } : {}), priority: item.priority,
      } } });
    } else {
      items.push({ ...base, section: "fyi", prepare: null, proposalId: null });
    }
  }

  for (const task of input.tasks) {
    if (task.status === "DONE") continue;
    const due = task.dueAt ? new Date(task.dueAt) : null;
    const section: BriefSectionId = due && due <= dayEnd ? "attention" : "upcoming";
    items.push({
      id: `task:${task.id}`, section, kind: "task", category: "task", title: task.title, summary: task.description ?? "Open task in IRO.",
      source: { type: "task", id: task.id, title: task.title, at: iso(task.dueAt) },
      deadline: iso(task.dueAt), importance: (task.priority as Importance) ?? "MEDIUM", requiresAction: section === "attention", suggestedAction: null, prepare: null, proposalId: null,
    });
  }

  for (const event of input.events) {
    const start = new Date(event.start);
    if (new Date(event.end) < now) continue;
    const section: BriefSectionId = start <= dayEnd ? "today" : "upcoming";
    items.push({
      id: `event:${event.id}`, section, kind: "event", category: "calendar", title: event.title, summary: event.location ? `At ${event.location}.` : "Calendar event.",
      source: calendarSource(event), deadline: event.start, importance: "MEDIUM", requiresAction: false, suggestedAction: null, prepare: null, proposalId: null,
    });
  }

  const order: Record<Importance, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  const byUrgency = (a: BriefItem, b: BriefItem) => {
    const aTime = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime || order[a.importance] - order[b.importance];
  };

  return (["attention", "today", "upcoming", "fyi"] as const).map((id) => ({
    id, ...sectionMeta[id], items: items.filter((item) => item.section === id).sort(byUrgency),
  }));
}
