import type { BriefSection } from "@/lib/analysis/sections";
import type { ActionStatus } from "@/lib/actions/engine";

export type Priority = "LOW" | "MEDIUM" | "HIGH";

export type Item = {
  id: string; summary: string; reason: string; category: string; priority: Priority; deadline: string | null;
  sourceType: string; sourceId: string; requiresAction: boolean; suggestedAction: string | null;
  sourceTitle?: string | null; sourceFrom?: string | null; sourceAt?: string | null; sourceUrl?: string | null;
};
export type Task = { id: string; title: string; description: string | null; status: string; priority: string; dueAt: string | null };
export type Pending = {
  id: string; toolName: string; arguments: string; explanation: string; status: ActionStatus; requestedBy: string; sourceRef: string | null;
  createdAt: string; decidedAt: string | null; executedAt: string | null; completedAt: string | null; error: string | null; result: string | null;
};
export type Event = { id: string; title: string; start: string; end: string; location?: string | null; htmlLink?: string | null };
export type Brief = {
  narrative: string; sections: BriefSection[]; items: Item[]; tasks: Task[]; events: Event[]; pending: Pending[];
  model: string; demo: boolean; generatedAt: string;
};
