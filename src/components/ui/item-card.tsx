"use client";
import { ArrowUpRight, Clock3, FileText, Mail } from "lucide-react";
import { PriorityBadge, SourceBadge } from "./badges";
import type { Item } from "./types";
import { useI18n } from "@/lib/i18n/context";
import { sourceFromItem } from "@/lib/sources/reference";

/** One detected item (email or document) as a list row. */
export function ItemCard({ item }: { item: Item }) {
  const { t, format } = useI18n();
  const source = sourceFromItem(item);
  const Icon = item.sourceType === "document" ? FileText : Mail;
  return <article className="row">
    <span className={`icon-tile ${item.requiresAction && item.priority === "HIGH" ? "icon-tile-brand" : ""}`.trim()}><Icon aria-hidden="true"/></span>
    <div className="row-main">
      <div className="row-top"><span className={`category category-${item.category}`}>{t.categories[item.category] ?? item.category}</span><PriorityBadge priority={item.priority}/></div>
      <h3 className="row-title">{item.summary}</h3>
      <p className="row-text">{item.reason}</p>
      <div className="row-meta">
        <SourceBadge source={source}/>
        {item.deadline && <span className="chip"><Clock3 aria-hidden="true"/> {t.common.due} {format.deadline(item.deadline)}</span>}
        {!item.requiresAction && <span className="chip chip-good">{t.common.noActionRequired}</span>}
      </div>
      {item.suggestedAction && item.requiresAction && <div className="suggested suggested-inline"><ArrowUpRight aria-hidden="true"/><span>{item.suggestedAction}</span></div>}
    </div>
  </article>;
}
