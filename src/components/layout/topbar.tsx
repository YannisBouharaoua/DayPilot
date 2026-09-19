"use client";
import Link from "next/link";
import { Bell, UserRound } from "lucide-react";
import { DemoBadge } from "@/components/ui/badges";
import { Avatar } from "@/components/ui/avatar";
import { useI18n } from "@/lib/i18n/context";
import { LocaleSwitch } from "@/components/ui/locale-switch";
import { pageTitle } from "./sidebar";

export function Topbar({ pathname, demo, awaiting, account }: { pathname: string; demo: boolean; awaiting: number; account: string | null }) {
  const { t, format } = useI18n();
  return <header className="topbar">
    <div className="topbar-left"><span>{t.nav.brand}</span><span className="sep" aria-hidden="true">/</span><strong>{pageTitle(pathname, t)}</strong></div>
    <div className="topbar-right">
      <span className="topbar-date">{format.longDate()}</span>
      {demo && <DemoBadge/>}
      <span className="topbar-status" title={t.topbar.localTitle}><span className="dot" aria-hidden="true"/>{t.topbar.local}</span>
      <LocaleSwitch compact/>
      <span className="divider" aria-hidden="true"/>
      <Link href="/approvals" className="icon-btn" aria-label={awaiting ? t.topbar.bellSome(awaiting) : t.topbar.bellNone}>
        <Bell aria-hidden="true"/>{awaiting > 0 && <span className="pip" aria-hidden="true">{awaiting > 9 ? "9+" : awaiting}</span>}
      </Link>
      <Link href="/settings" className="icon-btn" aria-label={t.topbar.account} title={account ?? t.topbar.notConnected}>
        {account ? <Avatar name={account} size="sm"/> : <UserRound aria-hidden="true"/>}
      </Link>
    </div>
  </header>;
}
