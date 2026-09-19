"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { ToastProvider } from "@/components/ui/toast";
import { OrbDefs } from "@/components/ui/orb";
import { useI18n } from "@/lib/i18n/context";

export type ShellProps = { demo: boolean; awaiting: number; account?: string | null };

/** Sidebar + main column. Owns the mobile drawer state only. */
export function AppShell({ children, demo, awaiting, account = null }: ShellProps & { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  // Close the mobile drawer after navigating without an effect: reset when the path changes.
  if (open && openedAt !== pathname) { setOpen(false); setOpenedAt(pathname); }

  return <ToastProvider><div className={`shell ${open ? "nav-open" : ""}`.trim()}>
    <OrbDefs/>
    <a href="#main" className="skip-link">{t.nav.skip}</a>
    <Sidebar pathname={pathname} awaiting={awaiting} open={open} onToggle={() => { setOpenedAt(pathname); setOpen(!open); }}/>
    <div className="main">
      <Topbar pathname={pathname} demo={demo} awaiting={awaiting} account={account}/>
      <main id="main" className="content" tabIndex={-1}>{children}</main>
    </div>
  </div></ToastProvider>;
}
