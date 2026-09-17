"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle, Clock3 } from "lucide-react";
import { EmptyState, PageHeading, PriorityBadge, SectionTitle, type Task } from "./ui";

export function TasksClient({ tasks }: { tasks: Task[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function toggle(task: Task) {
    setBusy(task.id); setError("");
    try { const response = await fetch(`/api/tasks/${task.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: task.status === "DONE" ? "TODO" : "DONE" }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Update failed"); }
    finally { setBusy(null); }
  }
  return <><PageHeading eyebrow="WORK / TASKS" title="Tasks" description="A focused list of work you chose to keep."/>{error && <div className="error-box">{error}</div>}<section className="panel wide-panel"><SectionTitle title="All tasks" count={tasks.length}/>{tasks.length ? tasks.map((task) => <div className={`task-row ${task.status === "DONE" ? "done" : ""}`} key={task.id}><button className="task-check" aria-label={task.status === "DONE" ? "Reopen task" : "Complete task"} onClick={() => toggle(task)} disabled={busy === task.id}>{task.status === "DONE" ? <Check size={17}/> : <Circle size={20}/>}</button><div className="task-copy"><strong>{task.title}</strong>{task.description && <p>{task.description}</p>}<div className="item-meta"><span>{task.status.replaceAll("_", " ")}</span>{task.dueAt && <span><Clock3 size={13}/> Due {new Date(task.dueAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</span>}</div></div><PriorityBadge priority={task.priority}/></div>) : <EmptyState title="No tasks yet" detail="Approve a proposed task to add it here."/>}</section></>;
}
