"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarDays, Check, Clock3, ExternalLink, ListTodo, Mail, FileText } from "lucide-react";
import type { BriefItem } from "@/lib/analysis/sections";
import { useI18n } from "@/lib/i18n/context";
import { postJson, toClientError, type ClientError } from "@/lib/client/api";
import { PriorityBadge, SourceBadge } from "@/components/ui/badges";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";

const kindIcons = { source: Mail, task: ListTodo, event: CalendarDays } as const;

export function BriefItemCard({ item }: { item: BriefItem }) {
  const router = useRouter();
  const toast = useToast();
  const { t, format } = useI18n();
  const [state, setState] = useState<"idle" | "busy" | "done">(item.proposalId ? "done" : "idle");
  const [proposalId, setProposalId] = useState(item.proposalId);
  const [error, setError] = useState<ClientError | null>(null);
  const Icon = item.source.type === "document" ? FileText : kindIcons[item.kind];

  async function prepare() {
    if (!item.prepare) return;
    setState("busy"); setError(null);
    try {
      const created = await postJson<{ id: string }>("/api/v1/approvals", { toolName: item.prepare.toolName, arguments: item.prepare.arguments, explanation: `You asked IRO to prepare this from: ${item.title}. ${item.summary}`, source: item.source });
      setProposalId(created.id); setState("done");
      toast({ tone: "success", title: t.common.proposalReady, description: item.suggestedAction ?? item.title, action: { label: t.common.reviewProposal, href: `/approvals?action=${encodeURIComponent(created.id)}` } });
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); setState("idle"); }
  }

  return <article className={`row kind-${item.kind}`}>
    <span className={`icon-tile ${item.requiresAction && item.importance === "HIGH" ? "icon-tile-brand" : ""}`.trim()}><Icon aria-hidden="true"/></span>
    <div className="row-main">
      <div className="row-top">
        <span className={`category category-${item.category}`}>{t.categories[item.category] ?? item.category}</span>
        {item.requiresAction && <PriorityBadge priority={item.importance}/>}
      </div>
      <h3 className="row-title">{item.title}</h3>
      <p className="row-text">{item.summary}</p>
      <div className="row-meta">
        <SourceBadge source={item.source} compact={item.kind !== "source"}/>
        {item.deadline && <span className="chip"><Clock3 aria-hidden="true"/>{item.kind === "event" ? format.when(item.deadline) : `${t.common.due} ${format.deadline(item.deadline)}`}</span>}
        {item.source.url && <a className="chip source" href={item.source.url} target="_blank" rel="noopener noreferrer"><span>{t.common.openSource}</span> <ExternalLink aria-hidden="true"/></a>}
      </div>
      {item.suggestedAction && item.prepare && <div className="suggested">
        <div className="suggested-copy"><span className="label">{t.common.suggestedAction}</span><strong><ArrowUpRight aria-hidden="true"/>{item.suggestedAction}</strong></div>
        {state === "done" ? <LinkButton size="sm" href={proposalId ? `/approvals?action=${encodeURIComponent(proposalId)}` : "/approvals"}><Check aria-hidden="true"/> {t.common.reviewProposal}</LinkButton>
          : <Button size="sm" variant="primary" onClick={prepare} disabled={state === "busy"}>{state === "busy" ? t.common.preparing : t.common.prepareAction}</Button>}
      </div>}
      <ErrorState compact error={error} onRetry={prepare}/>
    </div>
  </article>;
}
