import { AlertCircle, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, Mail, FileText } from "lucide-react";

export type Item = { id: string; summary: string; reason: string; category: string; priority: "LOW" | "MEDIUM" | "HIGH"; deadline: string | null; sourceType: string; requiresAction: boolean; suggestedAction: string | null };
export type Task = { id: string; title: string; description: string | null; status: string; priority: string; dueAt: string | null };
export type Pending = { id: string; toolName: string; arguments: string; explanation: string; status: string; createdAt: string; error: string | null; result: string | null };
export type Event = { id: string; title: string; start: string; end: string };
export type Brief = { narrative: string; items: Item[]; tasks: Task[]; events: Event[]; pending: Pending[]; model: string; demo: boolean };

export function PriorityBadge({ priority }: { priority: string }) { return <span className={`badge priority-${priority.toLowerCase()}`}>{priority.toLowerCase()}</span>; }
export function StatusBadge({ status }: { status: string }) { return <span className={`badge status-${status.toLowerCase()}`}>{status.toLowerCase().replaceAll("_", " ")}</span>; }
export function EmptyState({ icon: Icon = CheckCircle2, title, detail }: { icon?: typeof CheckCircle2; title: string; detail: string }) { return <div className="empty-state"><Icon size={27} strokeWidth={1.5}/><strong>{title}</strong><p>{detail}</p></div>; }
export function SectionTitle({ title, count, action }: { title: string; count?: number; action?: React.ReactNode }) { return <div className="section-title"><div><h2>{title}</h2>{count !== undefined && <span className="count-pill">{count}</span>}</div>{action}</div>; }
export function ItemCard({ item }: { item: Item }) {
  const Icon = item.sourceType === "document" ? FileText : Mail;
  return <article className="item-card"><div className={`item-icon ${item.sourceType}`}><Icon size={18}/></div><div className="item-main"><div className="item-top"><h3>{item.summary}</h3><PriorityBadge priority={item.priority}/></div><p className="item-reason"><AlertCircle size={14}/>{item.reason}</p><div className="item-meta"><span>{item.sourceType === "email" ? "EMAIL" : "DOCUMENT"}</span>{item.deadline && <span><Clock3 size={13}/> Due {new Date(item.deadline).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span>}{!item.requiresAction && <span className="no-action">No action required</span>}</div>{item.suggestedAction && item.requiresAction && <div className="suggestion"><ArrowUpRight size={15}/>{item.suggestedAction}</div>}</div></article>;
}
export function EventRow({ event }: { event: Event }) { return <div className="event-row"><div className="event-time">{new Date(event.start).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</div><span className="event-line"/><CalendarDays size={17}/><strong>{event.title}</strong></div>; }
export function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
