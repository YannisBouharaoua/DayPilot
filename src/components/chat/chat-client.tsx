"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Inbox, MessageSquarePlus, Sparkles, Clock3 } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import type { ChatEvent, ChatMessageDTO } from "@/lib/agent/chat";
import { postJson, readNdjson, toClientError, ClientError } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Orb, type OrbState } from "@/components/ui/orb";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { useToast } from "@/components/ui/toast";
import type { Pending } from "@/components/ui/types";
import { ActivityTrail, ChatMessage } from "./message";
import { Composer } from "./composer";

type Live = { content: string; activity: string[] };

const starterIcons = [Sparkles, Inbox, CalendarDays, Clock3];

export function ChatClient({ initialMessages, initialProposals, demo, name = null, waiting = 0 }: { initialMessages: ChatMessageDTO[]; initialProposals: Pending[]; demo: boolean; name?: string | null; waiting?: number }) {
  const router = useRouter();
  const toast = useToast();
  const { t, format } = useI18n();
  const starters = t.chat.starters.map((starter, index) => ({ ...starter, icon: starterIcons[index] ?? Sparkles }));
  const [messages, setMessages] = useState(initialMessages);
  const [proposals, setProposals] = useState<Record<string, Pending>>(() => Object.fromEntries(initialProposals.map((action) => [action.id, action])));
  const [live, setLive] = useState<Live | null>(null);
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  // A short afterglow once a turn ends, so the entity visibly "lands".
  const [outcome, setOutcome] = useState<"success" | "error" | null>(null);
  useEffect(() => { if (!outcome) return; const timer = setTimeout(() => setOutcome(null), 1600); return () => clearTimeout(timer); }, [outcome]);
  const scroller = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = live !== null;
  const orbState: OrbState = live ? (live.content ? "writing" : live.activity.length ? "working" : "thinking") : outcome ?? (focused || input.trim() ? "listening" : "idle");

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: live ? "auto" : "smooth" });
  }, [messages, live]);

  const onProposalChanged = useCallback((action: Pending) => setProposals((current) => ({ ...current, [action.id]: action })), []);

  const send = useCallback(async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    setLive({ content: "", activity: [] });
    abort.current = new AbortController();
    try {
      const response = await fetch("/api/v1/chat/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }), signal: abort.current.signal });
      if (!response.ok) throw new ClientError(await response.json().catch(() => ({})));
      for await (const event of readNdjson<ChatEvent>(response)) {
        if (event.type === "user") setMessages((current) => [...current, event.message]);
        else if (event.type === "activity") setLive((current) => current && { ...current, activity: [...current.activity, event.label] });
        else if (event.type === "delta") setLive((current) => current && { ...current, content: current.content + event.text });
        else if (event.type === "proposal") onProposalChanged(event.action);
        else if (event.type === "done") {
          setMessages((current) => [...current, event.message]);
          setOutcome("success");
          if (event.proposals.length) toast({ tone: "info", title: t.chat.proposalsToast(event.proposals.length), description: t.chat.proposalsToastDesc, action: { label: t.chat.openApprovals, href: "/approvals" } });
        } else if (event.type === "error") throw new ClientError(event.error);
      }
    } catch (cause) {
      const error = toClientError(cause);
      setOutcome("error");
      if (error.details?.includes("AbortError")) setMessages((current) => [...current, { id: `local-${Date.now()}`, role: "assistant", kind: "error", content: t.chat.stopped, meta: {}, createdAt: new Date().toISOString() }]);
      else setMessages((current) => [...current, { id: `local-${Date.now()}`, role: "assistant", kind: "error", content: error.message, meta: { error: { error: error.message, code: error.code, retryable: error.retryable, details: error.details } }, createdAt: new Date().toISOString() }]);
    } finally {
      setLive(null); abort.current = null; router.refresh();
    }
  }, [busy, onProposalChanged, router, toast, t]);

  async function reset() {
    if (busy) return;
    try { await postJson("/api/v1/chat/conversations"); setMessages([]); router.refresh(); }
    catch (cause) { toast({ tone: "danger", title: toClientError(cause).message }); }
  }

  const proposalsFor = (message: ChatMessageDTO) => (message.meta.proposalIds ?? []).map((id) => proposals[id]).filter((action): action is Pending => Boolean(action));
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t.chat.greeting.morning : hour < 18 ? t.chat.greeting.afternoon : t.chat.greeting.evening;

  return <section className="chat" aria-label={t.chat.ariaLabel}>
    <header className="chat-head">
      <div className="chat-head-main"><Orb size="sm" state={orbState}/><div><strong>{t.chat.name}</strong><span>{demo ? t.chat.subDemo : t.chat.sub}</span></div></div>
      <Button size="sm" variant="ghost" onClick={reset} disabled={busy}><MessageSquarePlus aria-hidden="true"/> {t.chat.newConversation}</Button>
    </header>

    <div className="chat-scroll" ref={scroller}>
      {messages.length === 0 && !live && <div className="chat-empty">
        <Orb size="lg" state={orbState} label={t.chat.name}/>
        <span className="chat-date">{format.longDate()}</span>
        <h1>{t.chat.greetingName(greeting, name)}<br/>{t.chat.question}</h1>
        <p className="chat-waiting">{t.chat.waitingCount(waiting)}</p>
        <div className="tiles" aria-label={t.chat.suggestions}>
          {starters.map(({ icon: Icon, label, prompt }) => <button key={label} type="button" className="tile" onClick={() => send(prompt)}><Icon aria-hidden="true"/>{label}</button>)}
        </div>
      </div>}
      {messages.map((message) => <ChatMessage key={message.id} message={message} proposals={proposalsFor(message)} onProposalChanged={onProposalChanged}/>)}
      {live && <div className="msg msg-assistant msg-live" aria-live="polite">
        <Orb size="sm" className="msg-avatar" state={orbState}/>
        <div className="msg-body">
          <div className="msg-head"><span className="msg-name">{t.chat.name}</span><span className="msg-model">{live.content ? t.chat.writing : t.chat.working}</span></div>
          <ActivityTrail steps={live.activity} live={!live.content}/>
          {live.content ? <MarkdownContent source={live.content}/> : <span className="typing" aria-hidden="true"><i/><i/><i/></span>}
        </div>
      </div>}
    </div>

    {messages.length > 0 && !busy && <div className="chips chips-inline" aria-label={t.chat.suggestions}>
      {starters.slice(0, 3).map(({ label, prompt }) => <button key={label} type="button" className="chip-btn chip-sm" onClick={() => send(prompt)}>{label}</button>)}
    </div>}
    <Composer value={input} onChange={setInput} onSubmit={() => send(input)} busy={busy} onStop={() => abort.current?.abort()} autoFocus orbState={orbState} onFocusChange={setFocused}/>
  </section>;
}
