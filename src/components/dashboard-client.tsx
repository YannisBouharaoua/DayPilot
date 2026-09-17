"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Play, Sparkles, ShieldCheck, CalendarDays } from "lucide-react";
import { type Brief, type Item, type Task, type Pending, ItemCard, EmptyState, SectionTitle, EventRow, PageHeading, StatusBadge } from "./ui";

type Initial = { items: Item[]; tasks: Task[]; pending: Pending[] };
export function DashboardClient({ initial }: { initial: Initial }) {
  const router = useRouter();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [prompt, setPrompt] = useState("Check what needs my attention today.");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const items = brief?.items ?? initial.items;
  const tasks = brief?.tasks ?? initial.tasks;
  const pending = brief?.pending ?? initial.pending;
  const active = items.filter((item) => item.requiresAction);

  async function run() {
    setRunning(true); setError("");
    try {
      const response = await fetch("/api/brief", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Brief failed");
      setBrief(result as Brief); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Brief failed"); }
    finally { setRunning(false); }
  }

  return <>
    <PageHeading eyebrow="OVERVIEW / TODAY" title="Your day, in focus." description="DayPilot finds what matters and prepares the next step. You decide what gets done." action={<div className="date-chip">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</div>}/>
    <div className="hero-panel"><div className="hero-copy"><span className="hero-kicker"><Sparkles size={15}/> DAILY OPERATIONS</span><h2>What needs your attention?</h2><p>Scan useful emails, document requests and deadlines. Every proposed write waits for your approval.</p><div className="hero-form"><input aria-label="Daily brief request" value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !running) run(); }}/><button className="primary-button" onClick={run} disabled={running || !prompt.trim()}><Play size={16} fill="currentColor"/>{running ? "Running brief..." : "Run Daily Brief"}</button></div>{error && <p className="error-text">{error}</p>}</div><div className="hero-decoration"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit-core">D</div></div></div>
    {brief && <div className="brief-banner"><div><span className="brief-label">LATEST BRIEF · {brief.model}</span><p>{brief.narrative}</p></div><span className="badge">{brief.demo ? "Demo mode" : "Codex"}</span></div>}
    <div className="stats-grid"><div className="stat-card"><span>NEEDS ATTENTION</span><strong>{active.length}</strong><small>Source backed items</small></div><div className="stat-card"><span>OPEN TASKS</span><strong>{tasks.length}</strong><small>On your radar</small></div><div className="stat-card"><span>AWAITING APPROVAL</span><strong>{pending.filter((action) => action.status === "PENDING").length}</strong><small>Nothing happens without you</small></div></div>
    <div className="dashboard-grid"><section className="panel attention-panel"><SectionTitle title="Needs Attention" count={active.length} action={<Link href="/inbox" className="text-link">View inbox <ArrowRight size={15}/></Link>}/>{active.length ? <div className="item-list">{active.map((item) => <ItemCard key={item.id} item={item}/>)}</div> : <EmptyState title="All clear for now" detail="Run a daily brief to check recent sources."/>}</section><div className="dashboard-side"><section className="panel"><SectionTitle title="Today" count={brief?.events.length ?? 0}/>{brief?.events.length ? brief.events.map((event) => <EventRow key={event.id} event={event}/>) : <EmptyState icon={CalendarDays} title="No events shown" detail="Today’s calendar appears after a brief when useful."/>}</section><section className="panel"><SectionTitle title="Pending Actions" count={pending.filter((action) => action.status === "PENDING").length} action={<Link href="/actions" className="text-link">Review all <ArrowRight size={15}/></Link>}/>{pending.filter((action) => action.status === "PENDING").slice(0, 2).map((action) => <div className="mini-action" key={action.id}><ShieldCheck size={17}/><span>{action.toolName.replaceAll("_", " ")}</span><StatusBadge status={action.status}/></div>)}{!pending.some((action) => action.status === "PENDING") && <EmptyState icon={ShieldCheck} title="No pending actions" detail="Proposals appear here for your review."/>}</section></div></div>
  </>;
}
