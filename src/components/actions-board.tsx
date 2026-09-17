"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, ShieldCheck, X } from "lucide-react";
import { EmptyState, PageHeading, SectionTitle, StatusBadge, type Pending } from "./ui";

function title(name: string) { return ({ create_email_draft: "Create Gmail draft", create_calendar_event: "Create calendar event", create_task: "Create task" } as Record<string, string>)[name] ?? name; }
function label(key: string) { return ({ to: "To", subject: "Subject", body: "Body", title: "Title", description: "Description", start: "Start", end: "End", dueAt: "Due date", priority: "Priority" } as Record<string, string>)[key] ?? key; }
function resultLabel(action: Pending) {
  if (action.status !== "EXECUTED") return null;
  const simulation = action.result?.includes('"simulated":true');
  if (action.toolName === "create_task") return "Task created in DayPilot.";
  if (action.toolName === "create_email_draft") return simulation ? "Draft simulated in demo mode." : "Draft created in Gmail.";
  if (action.toolName === "create_calendar_event") return simulation ? "Event simulated in demo mode." : "Event created in Google Calendar.";
  return "Action completed.";
}

function ActionCard({ action }: { action: Pending }) {
  const router = useRouter();
  const original = JSON.parse(action.arguments) as Record<string, string>;
  const [fields, setFields] = useState(original);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function mutate(mode: "approve" | "reject" | "edit") {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/actions/${action.id}/${mode}`, { method: mode === "edit" ? "PATCH" : "POST", ...(mode === "edit" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Action failed");
      if (mode === "edit") setEditing(false);
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed"); }
    finally { setBusy(false); }
  }
  return <article className="action-card"><div className="action-card-head"><div className="action-card-icon"><ShieldCheck size={20}/></div><div><span className="action-overline">PROPOSED ACTION</span><h3>{title(action.toolName)}</h3></div><StatusBadge status={action.status}/></div><div className="action-fields">{Object.entries(editing ? fields : original).map(([key, value]) => <div className="action-field" key={key}><label htmlFor={`${action.id}-${key}`}>{label(key)}</label>{editing ? key === "body" || key === "description" ? <textarea id={`${action.id}-${key}`} value={value ?? ""} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}/> : key === "priority" ? <select id={`${action.id}-${key}`} value={value ?? "MEDIUM"} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}><option>LOW</option><option>MEDIUM</option><option>HIGH</option></select> : <input id={`${action.id}-${key}`} value={value ?? ""} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}/> : <div className={`field-value ${key === "body" ? "body-value" : ""}`}>{String(value)}</div>}</div>)}</div><div className="action-why"><strong>Why this matters</strong><p>{action.explanation}</p></div>{action.error && <div className="error-box">{action.error}</div>}{action.result && <div className="success-box">{resultLabel(action)}</div>}{error && <div className="error-box">{error}</div>}{action.status === "PENDING" && <div className="action-controls">{editing ? <><button className="secondary-button" onClick={() => { setEditing(false); setFields(original); }} disabled={busy}>Cancel</button><button className="primary-button" onClick={() => mutate("edit")} disabled={busy}><Check size={16}/> Save changes</button></> : <><button className="ghost-button" onClick={() => mutate("reject")} disabled={busy}><X size={16}/> Reject</button><button className="secondary-button" onClick={() => setEditing(true)} disabled={busy}><Pencil size={15}/> Edit</button><button className="primary-button" onClick={() => mutate("approve")} disabled={busy}><Check size={16}/> Approve</button></>}</div>}</article>;
}

export function ActionsBoard({ actions }: { actions: Pending[] }) {
  const pending = actions.filter((action) => action.status === "PENDING");
  const history = actions.filter((action) => action.status !== "PENDING");
  return <><PageHeading eyebrow="CONTROL / APPROVALS" title="Pending actions" description="Review the exact content and reason before anything is created."/><div className="approval-note"><ShieldCheck size={20}/><div><strong>You remain in control.</strong><p>Read, think and propose happen automatically. Every write waits for your approval. DayPilot never sends email.</p></div></div><section className="actions-section"><SectionTitle title="Awaiting your decision" count={pending.length}/>{pending.length ? <div className="action-grid">{pending.map((action) => <ActionCard key={action.id} action={action}/>)}</div> : <EmptyState icon={ShieldCheck} title="No pending actions" detail="Run a daily brief to get source backed proposals."/>}</section>{history.length > 0 && <section className="actions-section"><SectionTitle title="History" count={history.length}/><div className="action-grid">{history.map((action) => <ActionCard key={action.id} action={action}/>)}</div></section>}</>;
}
