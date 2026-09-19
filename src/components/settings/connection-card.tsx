"use client";
import type { ConnectionState } from "@/lib/status/connections";
import { useI18n } from "@/lib/i18n/context";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";

const stateTone: Record<ConnectionState, BadgeTone> = { connected: "success", disconnected: "neutral", connecting: "info", error: "danger" };

export function ConnectionPill({ state, loading = false }: { state: ConnectionState | null; loading?: boolean }) {
  const { t } = useI18n();
  const effective: ConnectionState = loading ? "connecting" : state ?? "disconnected";
  return <Badge tone={stateTone[effective]} dot role="status" className={`connection-status ${effective}`}>{t.connection[effective]}</Badge>;
}

export function ConnectionCard({ icon, title, description, state, loading, rows, actions, children }: {
  icon: React.ReactNode; title: string; description: string; state: ConnectionState | null; loading?: boolean;
  rows: Array<{ label: string; value: React.ReactNode }>; actions?: React.ReactNode; children?: React.ReactNode;
}) {
  return <Card as="section" className="connection-card" aria-labelledby={`conn-${title}`}>
    <CardHeader>
      <div className="connection-identity">
        <span className={`icon-tile ${state === "connected" ? "icon-tile-brand" : ""}`.trim()}>{icon}</span>
        <div className="card-header-main"><h3 id={`conn-${title}`} className="card-title">{title}</h3><p className="card-description">{description}</p></div>
      </div>
      <ConnectionPill state={state} loading={loading}/>
    </CardHeader>
    <CardContent>
      <dl className="kv">{rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{loading ? <span className="skeleton-line inline" aria-hidden="true"/> : row.value}</dd></div>)}</dl>
      {children}
    </CardContent>
    {actions && <CardFooter spread><div className="connection-actions">{actions}</div></CardFooter>}
  </Card>;
}
