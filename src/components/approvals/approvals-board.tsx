"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { ApprovalCard } from "./approval-card";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import type { Pending } from "@/components/ui/types";
import { useI18n } from "@/lib/i18n/context";

type Filter = "all" | "COMPLETED" | "REJECTED" | "FAILED";

/**
 * Renders every PendingAction. Status buckets mirror the engine's enum
 * exactly; anything in PENDING_APPROVAL always gets Reject + an explicit
 * approve button inside its card.
 */
export function ApprovalsBoard({ actions, highlightId }: { actions: Pending[]; highlightId?: string | null }) {
  const params = useSearchParams();
  const { t } = useI18n();
  const highlighted = highlightId ?? params?.get("action") ?? null;
  const [filter, setFilter] = useState<Filter>("all");
  // Local copy so a decision is reflected immediately from the server's response, before the route refreshes.
  const [local, setLocal] = useState<Record<string, Pending>>({});
  const merged = actions.map((action) => local[action.id] ?? action);
  const awaiting = merged.filter((action) => action.status === "PENDING_APPROVAL" || action.status === "PROPOSED");
  const inFlight = merged.filter((action) => action.status === "APPROVED" || action.status === "EXECUTING");
  const history = merged.filter((action) => ["COMPLETED", "REJECTED", "FAILED"].includes(action.status)).filter((action) => filter === "all" || action.status === filter);
  const onChanged = (updated: Pending) => setLocal((current) => ({ ...current, [updated.id]: updated }));
  const card = (action: Pending) => <ApprovalCard key={action.id} action={action} highlighted={action.id === highlighted} onChanged={onChanged} defaultExpanded={false}/>;

  return <div className="stack stack-lg content-narrow">
    <PageHeader title={t.approvals.title} description={t.approvals.description}/>

    <section aria-labelledby="awaiting-title" className="stack">
      <SectionHeader id="awaiting-title" title={t.approvals.awaiting} count={awaiting.length}/>
      {awaiting.length ? <div className="stack">{awaiting.map(card)}</div>
        : <Card><CardContent><EmptyState icon={ShieldCheck} title={t.approvals.noneTitle} detail={t.approvals.noneDetail}/></CardContent></Card>}
    </section>

    {inFlight.length > 0 && <section aria-labelledby="inflight-title" className="stack">
      <SectionHeader id="inflight-title" title={t.approvals.inProgress} count={inFlight.length}/>
      <div className="stack">{inFlight.map(card)}</div>
    </section>}

    <section aria-labelledby="history-title" className="stack">
      <SectionHeader id="history-title" title={t.approvals.history} count={history.length} action={
        <div className="segmented" role="tablist" aria-label={t.approvals.filter}>
          {(["all", "COMPLETED", "REJECTED", "FAILED"] as Filter[]).map((value) => <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{t.approvals.filters[value]}</button>)}
        </div>
      }/>
      {history.length ? <div className="stack">{history.map(card)}</div>
        : <Card><CardContent><EmptyState compact title={t.approvals.noHistoryTitle} detail={t.approvals.noHistoryDetail}/></CardContent></Card>}
    </section>
  </div>;
}
