"use client";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Orb } from "@/components/ui/orb";
import type { ChatMessageDTO } from "@/lib/agent/chat";
import { useI18n } from "@/lib/i18n/context";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { JournalContent } from "@/components/ui/journal-content";
import { Badge } from "@/components/ui/badge";
import { localizedError } from "@/components/ui/states";
import { ProposalInline } from "./proposal-inline";
import type { Pending } from "@/components/ui/types";

export function ActivityTrail({ steps, live = false }: { steps: string[]; live?: boolean }) {
  const { t } = useI18n();
  if (!steps.length) return null;
  return <ol className={`activity ${live ? "activity-live" : ""}`.trim()} aria-label={t.chat.activityLabel}>
    {steps.map((step, index) => <li key={`${step}-${index}`} className={live && index === steps.length - 1 ? "current" : "done"}>{step}</li>)}
  </ol>;
}

export function ChatMessage({ message, proposals, onProposalChanged }: { message: ChatMessageDTO; proposals: Pending[]; onProposalChanged: (action: Pending) => void }) {
  const { t, format } = useI18n();
  if (message.role === "user") {
    return <div className="msg msg-user"><div className="msg-bubble">{message.content}</div><time className="msg-time" dateTime={message.createdAt}>{format.when(message.createdAt)}</time></div>;
  }
  const failure = message.kind === "error" ? localizedError({ message: message.content, code: message.meta.error?.code, details: message.meta.error?.details }, t) : null;
  return <div className={`msg msg-assistant ${message.kind === "error" ? "msg-error" : ""} ${message.kind === "brief" ? "msg-brief" : ""}`.replace(/\s+/g, " ").trim()}>
    {message.kind === "error" ? <span className="msg-avatar" aria-hidden="true"><AlertTriangle/></span> : <Orb size="sm" className="msg-avatar"/>}
    <div className="msg-body">
      <div className="msg-head">
        <span className="msg-name">{t.chat.name}</span>
        {message.kind === "brief" && <Badge tone="brand"><Sparkles aria-hidden="true"/> {t.chat.dailyBrief}</Badge>}
        {message.meta.model && <span className="msg-model">{message.meta.model}</span>}
        <time className="msg-time" dateTime={message.createdAt}>{format.when(message.createdAt)}</time>
      </div>
      {message.meta.activity && <ActivityTrail steps={message.meta.activity}/>}
      {failure
        ? <div className="callout callout-danger"><AlertTriangle aria-hidden="true"/><div className="callout-body"><strong>{failure.message}</strong>{failure.details && <p className="text-xs">{failure.details}</p>}</div></div>
        : message.kind === "pending" ? <span className="typing" aria-hidden="true"><i/><i/><i/></span>
        : message.kind === "brief" ? <JournalContent source={message.content}/>
        : <MarkdownContent source={message.content}/>}
      {proposals.length > 0 && <div className="proposals" aria-label={t.chat.proposalsLabel}>
        <span className="label">{t.chat.waitingApproval}</span>
        {proposals.map((action) => <ProposalInline key={action.id} action={action} onChanged={onProposalChanged}/>)}
      </div>}
    </div>
  </div>;
}
