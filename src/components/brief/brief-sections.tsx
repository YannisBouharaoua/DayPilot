import { CalendarDays, CheckCircle2, Info, Sparkles } from "lucide-react";
import type { BriefSection } from "@/lib/analysis/sections";
import { i18nFor, type Locale } from "@/lib/i18n";
import { BriefItemCard } from "./brief-item-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

const emptyIcons = { attention: CheckCircle2, today: CalendarDays, upcoming: Sparkles, fyi: Info } as const;

export function BriefSectionPanel({ section, locale, hideWhenEmpty = false }: { section: BriefSection; locale: Locale; hideWhenEmpty?: boolean }) {
  if (hideWhenEmpty && section.items.length === 0) return null;
  const { t } = i18nFor(locale);
  const copy = t.sections[section.id];
  return <Card as="section" className={`brief-section brief-${section.id}`} aria-labelledby={`section-${section.id}`}>
    <CardHeader><CardTitle id={`section-${section.id}`} count={section.items.length} description={copy.subtitle} small={section.id === "today"}>{copy.title}</CardTitle></CardHeader>
    <CardContent flush>
      {section.items.length ? <div className="rows">{section.items.map((item) => <BriefItemCard key={item.id} item={item}/>)}</div>
        : <EmptyState compact icon={emptyIcons[section.id]} title={copy.emptyTitle} detail={copy.emptyDetail}/>}
    </CardContent>
  </Card>;
}
