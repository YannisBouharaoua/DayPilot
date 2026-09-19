"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, ChevronDown, ListTodo, Mail, Pencil, Send, Trash2, X } from "lucide-react";
import { describeAction } from "@/lib/actions/catalog";
import { actionText, outcomeText } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/context";
import { parseSourceRef } from "@/lib/sources/reference";
import { postJson, requestJson, toClientError, type ClientError } from "@/lib/client/api";
import { PriorityBadge, RiskBadge, SourceBadge, StatusBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ErrorState, SuccessNote } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { proposalSummary } from "@/lib/actions/summary";
import { ConfirmDialog } from "./confirm-dialog";
import { datetime, displayValue, multiline, summaryRows, type FieldValue, type Fields } from "./fields";
import type { Pending } from "@/components/ui/types";

type Mode = "approve" | "reject" | "edit" | "escalate";

const icons = { gmail: Mail, calendar: CalendarDays, task: ListTodo } as const;

/** The only status in which the user can act. Single source of truth: the engine's enum. */
const ACTIONABLE: Pending["status"] = "PENDING_APPROVAL";

function toLocalInput(value: FieldValue) {
  if (typeof value !== "string" || !value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function prepareForSave(fields: Fields): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === "") continue;
    if (datetime.has(key) && typeof value === "string") output[key] = new Date(value).toISOString();
    else if (key === "guests" && typeof value === "string") output[key] = value.split(/[,\s]+/).filter(Boolean);
    else output[key] = value;
  }
  return output;
}

export function ApprovalCard({ action, highlighted = false, onChanged, defaultExpanded = true }: { action: Pending; highlighted?: boolean; onChanged?: (action: Pending) => void; defaultExpanded?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { t, format } = useI18n();
  const [expanded, setExpanded] = useState(defaultExpanded || highlighted);
  const definition = describeAction(action.toolName);
  const text = actionText(t, action.toolName);
  const outcome = outcomeText(t, action);
  const Icon = icons[definition.kind];
  const original = JSON.parse(action.arguments) as Fields;
  const [fields, setFields] = useState<Fields>(original);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState<ClientError | null>(null);
  const inFlight = useRef(false);
  const cardRef = useRef<HTMLElement>(null);
  const source = parseSourceRef(action.sourceRef);
  const awaiting = action.status === ACTIONABLE;
  const keys = definition.fields.length ? definition.fields.filter((key) => editing || original[key] !== undefined) : Object.keys(original);

  useEffect(() => {
    if (highlighted && typeof cardRef.current?.scrollIntoView === "function") cardRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlighted]);

  /**
   * Every decision goes to the server; the UI only reflects what the server
   * returns. A ref guards against a second click landing before React
   * re-renders with the disabled state.
   */
  async function mutate(mode: Mode) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(mode); setError(null);
    try {
      const updated = mode === "edit"
        ? await requestJson<Pending>(`/api/v1/approvals/${action.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(prepareForSave(fields)) })
        : await postJson<Pending>(`/api/v1/approvals/${action.id}/${mode}`);
      setEditing(false); setConfirming(false);
      onChanged?.(updated);
      if (mode === "approve") toast(updated.status === "FAILED" ? { tone: "danger", title: t.proposal.failed(text.title), description: updated.error ?? undefined } : { tone: "success", title: outcomeText(t, updated) ?? t.proposal.done(text.title), description: proposalSummary(updated) ?? undefined });
      else if (mode === "reject") toast({ tone: "info", title: t.proposal.rejected, description: proposalSummary(updated) ?? undefined });
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { inFlight.current = false; setBusy(null); }
  }

  /**
   * "Send instead": turns a draft proposal into a separate gmail.send_email
   * proposal requested by the user. Nothing is sent here; the new action
   * lands in Approvals and still needs "Approve & send" plus confirmation.
   */
  async function escalateToSend() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy("escalate"); setError(null);
    try {
      const created = await postJson<Pending>("/api/v1/approvals", {
        toolName: "send_email", arguments: original, source,
        explanation: `You chose to send this message instead of saving a draft. Original proposal: ${action.explanation}`,
      });
      router.push(`/approvals?action=${encodeURIComponent(created.id)}`);
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { inFlight.current = false; setBusy(null); }
  }

  function approve() {
    if (definition.confirm && !confirming) { setConfirming(true); return; }
    void mutate("approve");
  }

  const busyLabel = busy === "approve" ? text.busy : busy === "reject" ? t.proposal.rejecting : busy === "escalate" ? t.approvals.preparingSend : t.approvals.saving;
  const disabled = busy !== null;

  const summary = proposalSummary(action);
  const open = expanded || editing;
  const detailsId = `${action.id}-details`;

  return <article ref={cardRef} className={`card approval-card risk-${definition.risk} ${awaiting ? "" : "settled"} ${highlighted ? "highlighted" : ""} ${open ? "open" : ""}`.replace(/\s+/g, " ").trim()} aria-labelledby={`${action.id}-title`} data-status={action.status} data-action-id={action.id}>
    <header className="approval-row">
      <span className={`icon-tile ${definition.risk === "high" ? "icon-tile-dark" : "icon-tile-brand"}`}><Icon aria-hidden="true"/></span>
      <button type="button" className="approval-summary" onClick={() => setExpanded(!open)} aria-expanded={open} aria-controls={detailsId} aria-label={`${text.title}${summary ? ` — ${summary}` : ""}: ${open ? t.approvals.hideDetails : t.approvals.showDetails}`}>
        <span className="row-top"><h3 id={`${action.id}-title`} className="row-title">{text.title}</h3><RiskBadge risk={definition.risk}/>{!awaiting && <StatusBadge status={action.status}/>}</span>
        <span className="row-text truncate">{summary ?? text.effect}</span>
        <span className="row-meta"><span className="chip">{action.requestedBy === "user" ? t.common.requestedByYou : t.nav.brand} · {format.when(action.createdAt)}</span>{source && <SourceBadge source={source} compact/>}</span>
      </button>
      <div className="approval-quick">
        {awaiting && !editing && <>
          <Button key="reject" size="sm" variant="ghost" onClick={() => mutate("reject")} disabled={disabled}><X aria-hidden="true"/>{busy === "reject" ? busyLabel : t.common.reject}</Button>
          <Button key="approve" size="sm" variant={definition.risk === "high" ? "danger" : "primary"} onClick={approve} disabled={disabled} aria-busy={busy === "approve"}><Check aria-hidden="true"/>{busy === "approve" ? busyLabel : text.cta}</Button>
        </>}
        <button type="button" className={`btn btn-ghost btn-sm btn-icon approval-toggle ${open ? "open" : ""}`.trim()} onClick={() => setExpanded(!open)} aria-expanded={open} aria-controls={detailsId} aria-label={open ? t.approvals.hideDetails : t.approvals.showDetails}><ChevronDown aria-hidden="true"/></button>
      </div>
    </header>

    {(error || (action.status === "FAILED" && action.error) || outcome) && <div className="approval-notes">
      {action.status === "FAILED" && action.error && <ErrorState compact error={{ message: t.approvals.failedNoRetry, details: action.error, retryable: false }}/>}
      {outcome && <SuccessNote>{outcome}</SuccessNote>}
      <ErrorState compact error={error} onRetry={error?.retryable ? () => setError(null) : undefined}/>
    </div>}

    <div id={detailsId} className="approval-details" hidden={!open}>
      <p className="approval-effect">{text.effect}</p>
      <dl className="approval-meta">
        <div><dt className="label">{t.approvals.requestedBy}</dt><dd>{action.requestedBy === "user" ? t.common.requestedByYou : t.common.requestedByAgent}</dd></div>
        <div><dt className="label">{t.approvals.created}</dt><dd>{format.when(action.createdAt)}</dd></div>
        {source && <div><dt className="label">{t.approvals.source}</dt><dd><SourceBadge source={source}/></dd></div>}
        {action.decidedAt && <div><dt className="label">{action.status === "REJECTED" ? t.approvals.rejectedAt : t.approvals.approvedAt}</dt><dd>{format.when(action.decidedAt)}</dd></div>}
        {action.completedAt && <div><dt className="label">{action.status === "FAILED" ? t.approvals.failedAt : t.approvals.completedAt}</dt><dd>{format.when(action.completedAt)}</dd></div>}
        <div><dt className="label">{t.approvals.type}</dt><dd><code>{definition.type}</code></dd></div>
      </dl>

      <dl className="approval-fields">
        {keys.map((key) => {
          const value = editing ? fields[key] : original[key];
          const id = `${action.id}-${key}`;
          return <div className="approval-field" key={key}>
            <dt>{editing ? <label htmlFor={id} className="field-label">{t.fields[key] ?? key}</label> : <span id={`${id}-label`} className="field-label">{t.fields[key] ?? key}</span>}</dt>
            <dd>
              {!editing ? <div className={`field-value ${multiline.has(key) ? "multiline" : ""}`.trim()} aria-labelledby={`${id}-label`}>{key === "priority" && typeof value === "string" ? <PriorityBadge priority={value}/> : displayValue(key, value, format)}</div>
                : multiline.has(key) ? <Textarea id={id} value={typeof value === "string" ? value : ""} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}/>
                : key === "priority" ? <Select id={id} value={typeof value === "string" ? value : "MEDIUM"} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}><option>LOW</option><option>MEDIUM</option><option>HIGH</option></Select>
                : datetime.has(key) ? <Input id={id} type="datetime-local" value={toLocalInput(value)} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}/>
                : key === "eventId" ? <Input id={id} value={typeof value === "string" ? value : ""} readOnly aria-readonly="true"/>
                : <Input id={id} value={Array.isArray(value) ? value.join(", ") : value ?? ""} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}/>}
            </dd>
          </div>;
        })}
      </dl>

      <div className="approval-why"><span className="label">{t.approvals.why}</span><p>{action.explanation}</p></div>

      {awaiting && <footer className="card-footer approval-controls">
        {editing ? <>
          <Button key="cancel" variant="ghost" onClick={() => { setEditing(false); setFields(original); }} disabled={disabled}>{t.common.cancel}</Button>
          <Button key="save" variant="primary" onClick={() => mutate("edit")} disabled={disabled}><Check aria-hidden="true"/>{busy === "edit" ? busyLabel : t.approvals.saveChanges}</Button>
        </> : <>
          <Button key="edit" onClick={() => setEditing(true)} disabled={disabled}><Pencil aria-hidden="true"/> {t.common.edit}</Button>
          {action.toolName === "create_email_draft" && <Button onClick={escalateToSend} disabled={disabled} title={t.approvals.sendInsteadTitle}><Send aria-hidden="true"/>{busy === "escalate" ? busyLabel : t.approvals.sendInstead}</Button>}
        </>}
      </footer>}
    </div>

    {confirming && definition.confirm && <ConfirmDialog
      title={text.confirmTitle ?? definition.confirm.title}
      cta={busy === "approve" ? busyLabel : text.confirmCta ?? definition.confirm.cta}
      icon={action.toolName === "send_email" ? <Send aria-hidden="true"/> : <Trash2 aria-hidden="true"/>}
      busy={disabled}
      summary={summaryRows(action, t, format)}
      onCancel={() => setConfirming(false)}
      onConfirm={() => mutate("approve")}
    />}
  </article>;
}
