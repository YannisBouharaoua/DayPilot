"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Inbox, ListTodo, FileText, ShieldCheck, Settings2, ArrowUpRight } from "lucide-react";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/actions", label: "Pending actions", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <div className="app-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark">D</span><span><strong>DAYPILOT</strong><small>PERSONAL OPS AGENT</small></span></Link>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="nav-links" aria-label="Main navigation">
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`nav-link ${pathname === href ? "active" : ""}`}><Icon size={18} strokeWidth={1.9}/><span>{label}</span>{pathname === href && <span className="nav-dot"/>}</Link>)}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-rule"/><p>READ · THINK · PROPOSE</p><strong>WRITE REQUIRES APPROVAL</strong><ArrowUpRight size={15}/></div>
    </aside>
    <div className="workspace"><header className="topbar"><span>Personal operations, under your control.</span><div className="topbar-right"><span className="status-dot"/> LOCAL FIRST <span className="topbar-divider"/> V0.1</div></header><main className="page-content">{children}</main></div>
  </div>;
}
