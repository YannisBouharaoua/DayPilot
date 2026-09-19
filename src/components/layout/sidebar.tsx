"use client";
import Link from "next/link";
import { LayoutDashboard, Inbox, ListTodo, FileText, MessageSquare, ShieldCheck, Settings2, Menu, X } from "lucide-react";
import { Orb } from "@/components/ui/orb";
import { useI18n } from "@/lib/i18n/context";
import type { Dictionary } from "@/lib/i18n";

type NavKey = "chat" | "today" | "inbox" | "documents" | "tasks" | "approvals" | "settings";
export const navigation: ReadonlyArray<{ group: keyof Dictionary["nav"]["groups"]; links: ReadonlyArray<{ href: string; key: NavKey; icon: typeof Inbox }> }> = [
  { group: "assistant", links: [{ href: "/", key: "chat", icon: MessageSquare }, { href: "/overview", key: "today", icon: LayoutDashboard }] },
  { group: "sources", links: [{ href: "/inbox", key: "inbox", icon: Inbox }, { href: "/documents", key: "documents", icon: FileText }] },
  { group: "work", links: [{ href: "/tasks", key: "tasks", icon: ListTodo }, { href: "/approvals", key: "approvals", icon: ShieldCheck }] },
  { group: "system", links: [{ href: "/settings", key: "settings", icon: Settings2 }] },
];

export function pageTitle(pathname: string, t: Dictionary) {
  if (pathname.startsWith("/actions")) return t.nav.approvals;
  for (const group of navigation) for (const link of group.links) if (link.href === pathname) return t.nav[link.key];
  return t.nav.brand;
}

export function Sidebar({ pathname, awaiting, open, onToggle }: { pathname: string; awaiting: number; open: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return <aside className="sidebar">
    <div className="sidebar-head">
      <Link href="/" className="brand" aria-label={t.nav.brand}>
        <Orb size="sm"/>
        <span><span className="brand-name">{t.nav.brand}</span><span className="brand-sub">{t.nav.tagline}</span></span>
      </Link>
      <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="main-nav" aria-label={open ? t.nav.close : t.nav.open} onClick={onToggle}>{open ? <X size={18}/> : <Menu size={18}/>}</button>
    </div>
    <nav id="main-nav" className="nav" aria-label={t.nav.groups.assistant}>
      {navigation.map((group) => <div className="nav-group" key={group.group}>
        <span className="nav-group-label">{t.nav.groups[group.group]}</span>
        {group.links.map(({ href, key, icon: Icon }) => {
          const active = pathname === href || (href === "/approvals" && pathname.startsWith("/actions"));
          return <Link key={href} href={href} className={`nav-link ${active ? "active" : ""}`.trim()} aria-current={active ? "page" : undefined}>
            <Icon strokeWidth={1.9} aria-hidden="true"/><span>{t.nav[key]}</span>
            {href === "/approvals" && awaiting > 0 && <span className="count" aria-label={t.nav.awaitingLabel(awaiting)}>{awaiting}</span>}
          </Link>;
        })}
      </div>)}
    </nav>
    <div className="sidebar-foot">
      <div className="policy-chip"><ShieldCheck aria-hidden="true"/><div><strong>{t.policy.title}</strong><span>{t.policy.sub}</span></div></div>
    </div>
  </aside>;
}
