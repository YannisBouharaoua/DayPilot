"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Check, ListTodo, Mail, Send, Trash2, X } from "lucide-react";
import { describeAction } from "@/lib/actions/catalog";
import { proposalSummary } from "@/lib/actions/summary";
import { actionText, outcomeText } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/context";
import { postJson, toClientError, type ClientError } from "@/lib/client/api";
import { parseSourceRef } from "@/lib/sources/reference";
import { RiskBadge, StatusBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import type { Pending } from "@/components/ui/types";
import { ConfirmDialog } from "@/components/approvals/confirm-dialog";
import { parseFields, summaryRows } from "@/components/approvals/fields";

const icons = { gmail: Mail, calendar: CalendarDays, task: ListTodo } as const;
type Mode = "approve" | "reject" | "send";

/**
 * A proposal, decided from inside the chat. Every decision goes through the
 * same server routes as the Approvals page. Irreversible actions (send,
 * delete) open the confirmation dialog right here, with the full content.
 *
 * "Send email" on a draft proposal is the shortcut the user asked for: it
 * creates the matching gmail.send_email proposal (requested by the user),
 * confirms it, then approves it — so the email leaves from IRO without
 * a detour through Gmail, and still never without an explicit confirmation.
 */
export function ProposalInline({ action, onChanged }: { action: Pending; onChanged?: (action: Pending) => void }) {
  const router = useRouter();
  const toast = useToast();
  const { t, format } = useI18n();
  // When a draft was sent from here, the send action replaces the draft in this card.
  const [sent, setSent] = useState<Pending | null>(null);
  const shown = sent ?? action;
  const definition = describeAction(shown.toolName);
  const text = actionText(t, shown.toolName);
  const Icon = icons[definition.kind];
  const [busy, setBusy] = useState<Mode | null>(null);
  const [confirming, setConfirming] = useState<"approve" | "send" | null>(null);
  const [error, setError] = useState<ClientError | null>(null);
  const inFlight = useRef(false);
  const awaiting = shown.status === "PENDING_APPROVAL";
  const summary = proposalSummary(shown);
  const isDraft = action.toolName === "create_email_draft";

  function report(updated: Pending, verb: string) {
    const label = actionText(t, updated.toolName).title;
    if (updated.status === "FAILED") toast({ tone: "danger", title: t.proposal.failed(label), description: updated.error ?? undefined, action: { label: t.common.seeInApprovals, href: `/approvals?action=${encodeURIComponent(updated.id)}` } });
    else toast({ tone: "success", title: verb, description: proposalSummary(updated) ?? undefined, action: { label: t.common.seeInApprovals, href: `/approvals?action=${encodeURIComponent(updated.id)}` } });
  }

  async function decide(mode: "approve" | "reject") {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(mode); setError(null);
    try {
      const updated = await postJson<Pending>(`/api/v1/approvals/${shown.id}/${mode}`);
      setConfirming(null);
      if (sent) setSent(updated); else onChanged?.(updated);
      if (mode === "approve") report(updated, outcomeText(t, updated) ?? t.proposal.done(text.title));
      else toast({ tone: "info", title: t.proposal.rejected, description: summary ?? undefined });
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { inFlight.current = false; setBusy(null); }
  }

  /** Draft → real send: propose send_email as the user, approve it, then retire the draft proposal it replaces. */
  async function sendNow() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy("send"); setError(null);
    try {
      const created = await postJson<Pending>("/api/v1/approvals", {
        toolName: "send_email", arguments: parseFields(action), source: parseSourceRef(action.sourceRef),
        explanation: `You chose to send this message directly from the chat instead of saving a draft. Original proposal: ${action.explanation}`,
      });
      const executed = await postJson<Pending>(`/api/v1/approvals/${created.id}/approve`);
      setSent(executed); setConfirming(null);
      report(executed, t.proposal.sent);
      if (executed.status !== "FAILED") {
        const retired = await postJson<Pending>(`/api/v1/approvals/${action.id}/reject`).catch(() => null);
        if (retired) onChanged?.(retired);
      }
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { inFlight.current = false; setBusy(null); }
  }

  function approve() {
    if (definition.confirm) { setConfirming("approve"); return; }
    void decide("approve");
  }

  const disabled = busy !== null;
  const sendRows = summaryRows({ toolName: "send_email", arguments: action.arguments }, t, format);
  const sendText = actionText(t, "send_email");

  return <div className={`proposal ${awaiting ? "" : "proposal-settled"}`.trim()} data-action-id={shown.id}>
    <span className={`icon-tile ${definition.risk === "high" ? "icon-tile-dark" : "icon-tile-brand"}`}><Icon aria-hidden="true"/></span>
    <div className="proposal-main">
      <div className="row-top"><span className="row-title">{text.title}</span><RiskBadge risk={definition.risk}/>{!awaiting && <StatusBadge status={shown.status}/>}</div>
      {summary && <span className="row-text truncate">{summary}</span>}
      <span className="proposal-effect">{!awaiting && shown.status === "COMPLETED" ? outcomeText(t, shown) : text.effect}</span>
      {shown.status === "FAILED" && shown.error && <ErrorState compact error={{ message: t.proposal.failed(text.title), details: shown.error, retryable: false }}/>}
      <ErrorState compact error={error}/>
    </div>
    <div className="proposal-actions">
      {awaiting ? <>
        <Button size="sm" variant="ghost" onClick={() => decide("reject")} disabled={disabled}><X aria-hidden="true"/>{busy === "reject" ? t.proposal.rejecting : t.common.reject}</Button>
        {isDraft
          ? <>
            <Button size="sm" onClick={() => decide("approve")} disabled={disabled} aria-busy={busy === "approve"} title={t.proposal.saveDraftTitle}><Check aria-hidden="true"/>{busy === "approve" ? text.busy : t.proposal.saveDraft}</Button>
            <Button size="sm" variant="primary" onClick={() => setConfirming("send")} disabled={disabled} aria-busy={busy === "send"}><Send aria-hidden="true"/>{busy === "send" ? t.proposal.sending : t.proposal.sendEmail}</Button>
          </>
          : <Button size="sm" variant={definition.risk === "high" ? "danger" : "primary"} onClick={approve} disabled={disabled} aria-busy={busy === "approve"}><Check aria-hidden="true"/>{busy === "approve" ? text.busy : text.cta}</Button>}
      </> : <Link href={`/approvals?action=${encodeURIComponent(shown.id)}`} className="btn-link">{t.common.details} <ArrowRight aria-hidden="true"/></Link>}
    </div>

    {confirming === "send" && <ConfirmDialog title={sendText.confirmTitle ?? t.proposal.sendEmail} cta={busy === "send" ? t.proposal.sending : sendText.confirmCta ?? t.proposal.sendEmail} icon={<Send aria-hidden="true"/>} busy={disabled}
      summary={sendRows} onCancel={() => setConfirming(null)} onConfirm={sendNow}/>}
    {confirming === "approve" && definition.confirm && <ConfirmDialog title={text.confirmTitle ?? definition.confirm.title} cta={busy === "approve" ? text.busy : text.confirmCta ?? definition.confirm.cta}
      icon={shown.toolName === "send_email" ? <Send aria-hidden="true"/> : <Trash2 aria-hidden="true"/>} busy={disabled}
      summary={summaryRows(shown, t, format)} onCancel={() => setConfirming(null)} onConfirm={() => decide("approve")}/>}
  </div>;
}
