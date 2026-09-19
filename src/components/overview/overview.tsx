import Link from "next/link";
import { AlertCircle, ArrowRight, ListTodo, MessageSquare, ShieldCheck, Sparkles } from "lucide-react";
import type { BriefSection } from "@/lib/analysis/sections";
import type { ChatMessageDTO } from "@/lib/agent/chat";
import { describeAction } from "@/lib/actions/catalog";
import { actionText, i18nFor, type Locale } from "@/lib/i18n";
import { BriefSectionPanel } from "@/components/brief/brief-sections";
import { PageHeader } from "@/components/layout/page-header";
import { LinkButton } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { JournalContent } from "@/components/ui/journal-content";
import { RiskBadge } from "@/components/ui/badges";
import { proposalSummary } from "@/lib/actions/summary";
import type { Pending } from "@/components/ui/types";

/** Decorative bars for KPI tiles: a stable shape derived from the count, never a real series. */
function bars(count: number) {
  return [0.3, 0.55, 0.4, 0.7, 0.5, 0.85, Math.min(1, 0.35 + count * 0.15)];
}

export function Overview({ sections, pending, openTasks, lastBrief, locale = "en" }: { sections: BriefSection[]; pending: Pending[]; openTasks: number; lastBrief: ChatMessageDTO | null; locale?: Locale }) {
  const { t, format } = i18nFor(locale);
  const awaiting = pending.filter((action) => action.status === "PENDING_APPROVAL");
  const attention = sections.find((section) => section.id === "attention")?.items.length ?? 0;
  const mainSections = sections.filter((section) => section.id !== "today");
  const today = sections.find((section) => section.id === "today");

  return <div className="stack stack-lg">
    <PageHeader title={t.overview.title} description={t.overview.description}
      actions={<LinkButton variant="primary" href="/"><MessageSquare aria-hidden="true"/> {t.overview.openChat}</LinkButton>}/>

    <div className="kpi-grid">
      <StatCard label={t.overview.kpiAttention} value={attention} hint={t.overview.kpiAttentionHint} icon={AlertCircle} bars={bars(attention)}/>
      <StatCard label={t.overview.kpiTasks} value={openTasks} icon={ListTodo} href="/tasks" cta={t.overview.kpiTasksCta} ariaLabel={t.overview.kpiTasksAria(openTasks)}/>
      <StatCard label={t.overview.kpiAwaiting} value={awaiting.length} icon={ShieldCheck} href="/approvals" cta={t.common.reviewApprovals} ariaLabel={t.overview.kpiAwaitingAria(awaiting.length)}/>
    </div>

    <div className="grid">
      <div className="col-8 stack">
        {lastBrief ? <Card as="section" aria-labelledby="last-brief">
          <CardHeader>
            <CardTitle id="last-brief" description={`${lastBrief.meta.model ?? t.nav.brand} · ${format.when(lastBrief.createdAt)}`}>{t.overview.lastBrief}</CardTitle>
            <Badge tone="brand"><Sparkles aria-hidden="true"/> {t.chat.dailyBrief}</Badge>
          </CardHeader>
          <CardContent><JournalContent source={lastBrief.content}/></CardContent>
        </Card> : <Card><CardContent><EmptyState compact icon={Sparkles} title={t.overview.noBriefTitle} detail={t.overview.noBriefDetail} action={<LinkButton size="sm" variant="primary" href="/">{t.overview.openChat}</LinkButton>}/></CardContent></Card>}
        {mainSections.map((section) => <BriefSectionPanel key={section.id} section={section} locale={locale} hideWhenEmpty={section.id !== "attention"}/>)}
      </div>
      <aside className="col-4 stack">
        <Card as="section" aria-labelledby="approvals-title">
          <CardHeader>
            <CardTitle id="approvals-title" count={awaiting.length} small>{t.overview.awaiting}</CardTitle>
            <Link href="/approvals" className="btn-link">{t.common.reviewApprovals} <ArrowRight aria-hidden="true"/></Link>
          </CardHeader>
          <CardContent flush>
            {awaiting.length ? <div className="rows">{awaiting.slice(0, 5).map((action) => {
              const definition = describeAction(action.toolName);
              const text = actionText(t, action.toolName);
              const summary = proposalSummary(action);
              return <div className="row row-compact" key={action.id}>
                <div className="row-main">
                  <span className="row-top"><span className="row-title">{text.title}</span><RiskBadge risk={definition.risk}/></span>
                  {summary && <span className="row-text truncate">{summary}</span>}
                </div>
                <Link href={`/approvals?action=${encodeURIComponent(action.id)}`} className="btn btn-ghost btn-sm btn-icon" aria-label={`${t.common.reviewAction} ${text.title.toLowerCase()}`} title={t.common.reviewAction}><ArrowRight aria-hidden="true"/></Link>
              </div>;
            })}</div> : <EmptyState compact icon={ShieldCheck} title={t.overview.caughtUpTitle} detail={t.overview.caughtUpDetail}/>}
          </CardContent>
        </Card>
        {today && <BriefSectionPanel section={today} locale={locale}/>}
      </aside>
    </div>
  </div>;
}
