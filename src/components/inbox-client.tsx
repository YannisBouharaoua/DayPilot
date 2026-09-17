"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { ItemCard, EmptyState, PageHeading, SectionTitle, type Item } from "./ui";

export function InboxClient({ items }: { items: Item[] }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  async function scan() {
    setRunning(true); setError("");
    try { const response = await fetch("/api/inbox/scan", { method: "POST" }); const data = await response.json(); if (!response.ok) throw new Error(data.error); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Scan failed"); }
    finally { setRunning(false); }
  }
  return <><PageHeading eyebrow="SOURCES / GMAIL" title="Inbox intelligence" description="Only messages that deserve attention become action items." action={<button className="secondary-button" onClick={scan} disabled={running}><RefreshCw size={16} className={running ? "spin" : ""}/>{running ? "Scanning..." : "Scan inbox"}</button>}/>{error && <div className="error-box">{error}</div>}<section className="panel wide-panel"><SectionTitle title="Detected items" count={items.length}/>{items.length ? <div className="item-list">{items.map((item) => <ItemCard key={item.id} item={item}/>)}</div> : <EmptyState title="No items yet" detail="Scan your inbox or run a daily brief to detect useful messages."/>}</section></>;
}
