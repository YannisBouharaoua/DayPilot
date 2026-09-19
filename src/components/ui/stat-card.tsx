import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";

type Props = {
  label: string; value: number | string; hint?: string; icon?: LucideIcon; tone?: "default" | "accent";
  /** Tiny bar sparkline; values 0..1. Purely decorative. */
  bars?: number[];
  href?: string; cta?: string; ariaLabel?: string;
};

/** KPI tile: label, big number, hint. Becomes a link when `href` is set. */
export function StatCard({ label, value, hint, icon: Icon, tone = "default", bars, href, cta, ariaLabel }: Props) {
  const body = <>
    <div className="stat-top"><span className="stat-label">{label}</span>{Icon && <Icon aria-hidden="true"/>}</div>
    <div className="stat-value">{value}</div>
    <div className="stat-foot">
      {href && cta ? <span className="btn-link">{cta} <ArrowRight aria-hidden="true"/></span> : <span>{hint}</span>}
      {bars && <span className="stat-bars" aria-hidden="true">{bars.map((v, i) => <span key={i} className={v >= 0.85 ? "hot" : v >= 0.4 ? "on" : ""} style={{ height: `${Math.max(3, Math.round(v * 22))}px` }}/>)}</span>}
    </div>
  </>;
  const cls = `card stat ${tone === "accent" ? "card-accent" : ""} ${href ? "card-interactive" : ""}`.replace(/\s+/g, " ").trim();
  return href ? <Link href={href} className={cls} aria-label={ariaLabel}>{body}</Link> : <div className={cls}>{body}</div>;
}
