"use client";
import { CalendarDays, FileText, ListTodo, Mail, ShieldCheck } from "lucide-react";
import type { RiskLevel } from "@/lib/actions/catalog";
import type { SourceReference } from "@/lib/sources/reference";
import { useI18n } from "@/lib/i18n/context";
import { Badge, type BadgeTone } from "./badge";

const priorityTone: Record<string, BadgeTone> = { HIGH: "danger", MEDIUM: "warning", LOW: "neutral" };
export function PriorityBadge({ priority }: { priority: string }) {
  const { t } = useI18n();
  const key = priority.toUpperCase() as keyof typeof t.priority;
  return <Badge tone={priorityTone[key] ?? "neutral"} dot>{t.priority[key] ?? priority}</Badge>;
}

const statusTone: Record<string, BadgeTone> = {
  PROPOSED: "warning", PENDING_APPROVAL: "warning", APPROVED: "info", EXECUTING: "info", COMPLETED: "success", REJECTED: "neutral", FAILED: "danger",
};
export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  return <Badge tone={statusTone[status] ?? "neutral"} dot className={`status-${status.toLowerCase()}`}>{t.status[status as keyof typeof t.status] ?? status.toLowerCase().replaceAll("_", " ")}</Badge>;
}

const riskTone: Record<RiskLevel, BadgeTone> = { low: "outline", medium: "warning", high: "danger" };
export function RiskBadge({ risk }: { risk: RiskLevel }) {
  const { t } = useI18n();
  return <Badge tone={riskTone[risk]} title={t.risk.title}>{t.risk[risk]}</Badge>;
}

export function DemoBadge() {
  const { t } = useI18n();
  return <Badge tone="warning" role="status" aria-label={t.common.demoData}>{t.common.demoData}</Badge>;
}

const sourceIcons = { gmail: Mail, calendar: CalendarDays, document: FileText, task: ListTodo, pending_action: ShieldCheck } as const;

/** "Gmail · Google Security · 09:31" — the receipt behind every recommendation. */
export function SourceBadge({ source, compact = false }: { source: SourceReference; compact?: boolean }) {
  const { t, format } = useI18n();
  const Icon = sourceIcons[source.type];
  const name = t.sources[source.type];
  const parts: string[] = [name];
  if (!compact && source.from) parts.push(source.from.replace(/<[^>]+>/g, "").trim());
  if (!compact && source.title && source.type !== "gmail") parts.push(source.title);
  // Task timestamps are due dates, often date-only at UTC midnight: never show them as a clock time.
  if (source.at) parts.push(source.type === "task" ? format.deadline(source.at) : format.when(source.at));
  const content = <><Icon aria-hidden="true"/><span>{parts.join(" · ")}</span></>;
  if (source.url) {
    return <a className="source" href={source.url} target="_blank" rel="noopener noreferrer" aria-label={t.sources.openIn(name)}>{content}</a>;
  }
  return <span className="source">{content}</span>;
}
