import { CheckCircle2 } from "lucide-react";

/** Calm empty screen: icon, one-line title, short explanation, one clear next step. */
export function EmptyState({ icon: Icon = CheckCircle2, title, detail, action, compact = false }: { icon?: typeof CheckCircle2; title: string; detail: string; action?: React.ReactNode; compact?: boolean }) {
  return <div className={`empty ${compact ? "empty-sm" : ""}`.trim()}>
    <span className="empty-icon"><Icon strokeWidth={1.75} aria-hidden="true"/></span>
    <strong>{title}</strong>
    <p>{detail}</p>
    {action && <div className="empty-action">{action}</div>}
  </div>;
}
