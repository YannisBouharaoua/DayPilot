import Link from "next/link";
import { AlertCircle, ArrowRight, CalendarDays, ListTodo, ShieldCheck } from "lucide-react";
import type { BriefSection } from "@/lib/analysis/sections";
import { describeAction } from "@/lib/actions/catalog";
import { proposalSummary } from "@/lib/actions/summary";
import { actionText, i18nFor, type Locale } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RiskBadge } from "@/components/ui/badges";
import type { Pending } from "@/components/ui/types";

/** Right-hand context: what is waiting on the user right now, with a way into each list. */
export function ChatRail({ sections, awaiting, openTasks, locale }: { sections: BriefSection[]; awaiting: Pending[]; openTasks: number; locale: Locale }) {
  const { t, format } = i18nFor(locale);
  const attention = sections.find((section) => section.id === "attention")?.items ?? [];
  const today = sections.find((section) => section.id === "today")?.items ?? [];
  return <aside className="chat-rail" aria-label={t.rail.ariaLabel}>
    <div className="rail-kpis">
      <Link href="/overview" className="rail-kpi"><AlertCircle aria-hidden="true"/><strong>{attention.length}</strong><span>{t.rail.attention}</span></Link>
      <Link href="/approvals" className="rail-kpi"><ShieldCheck aria-hidden="true"/><strong>{awaiting.length}</strong><span>{t.rail.toApprove}</span></Link>
      <Link href="/tasks" className="rail-kpi"><ListTodo aria-hidden="true"/><strong>{openTasks}</strong><span>{t.rail.openTasks}</span></Link>
    </div>

    <Card as="section" aria-labelledby="rail-approvals">
      <CardHeader><CardTitle id="rail-approvals" small count={awaiting.length}>{t.rail.toApprove}</CardTitle><Link href="/approvals" className="btn-link">{t.common.all} <ArrowRight aria-hidden="true"/></Link></CardHeader>
      <CardContent flush>
        {awaiting.length ? <div className="rows">{awaiting.slice(0, 4).map((action) => {
          const definition = describeAction(action.toolName);
          const text = actionText(t, action.toolName);
          return <Link key={action.id} href={`/approvals?action=${encodeURIComponent(action.id)}`} className="row row-compact rail-row">
            <div className="row-main"><span className="row-top"><span className="row-title">{text.title}</span><RiskBadge risk={definition.risk}/></span><span className="row-text truncate">{proposalSummary(action) ?? text.effect}</span></div>
          </Link>;
        })}</div> : <p className="rail-empty">{t.rail.nothingWaiting}</p>}
      </CardContent>
    </Card>

    <Card as="section" aria-labelledby="rail-attention">
      <CardHeader><CardTitle id="rail-attention" small count={attention.length}>{t.sections.attention.title}</CardTitle><Link href="/overview" className="btn-link">{t.nav.today} <ArrowRight aria-hidden="true"/></Link></CardHeader>
      <CardContent flush>
        {attention.length ? <div className="rows">{attention.slice(0, 4).map((item) => <div key={item.id} className="row row-compact rail-row">
          <div className="row-main"><span className="row-title">{item.title}</span><span className="row-meta">{item.deadline && <span className="chip">{t.common.due} {format.deadline(item.deadline)}</span>}<span className="chip">{t.sources[item.source.type]}</span></span></div>
        </div>)}</div> : <p className="rail-empty">{t.rail.nothingUrgent}</p>}
      </CardContent>
    </Card>

    {today.length > 0 && <Card as="section" aria-labelledby="rail-today">
      <CardHeader><CardTitle id="rail-today" small count={today.length}>{t.sections.today.title}</CardTitle></CardHeader>
      <CardContent flush><div className="rows">{today.slice(0, 4).map((item) => <div key={item.id} className="row row-compact rail-row">
        <CalendarDays aria-hidden="true" className="rail-icon"/><div className="row-main"><span className="row-title">{item.title}</span><span className="row-meta">{format.when(item.deadline ?? item.source.at ?? new Date())}</span></div>
      </div>)}</div></CardContent>
    </Card>}
  </aside>;
}
