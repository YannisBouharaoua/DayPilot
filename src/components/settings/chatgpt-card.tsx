"use client";
import { useEffect, useRef, useState } from "react";
import { Bot, Check, Copy, ExternalLink, LogOut, RefreshCw, X } from "lucide-react";
import type { CodexStatus } from "@/lib/status/connections";
import { postJson, requestJson, toClientError, type ClientError } from "@/lib/client/api";
import { useI18n } from "@/lib/i18n/context";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { ErrorState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ConnectionPill } from "./connection-card";

type Status = CodexStatus & { runtime: "codex-legacy" | "codex-user" };
type Code = { verificationUrl: string; userCode: string; expiresAt: string };
type Phase = "idle" | "explain" | "code";

/**
 * "Connect ChatGPT". The user only ever sees ChatGPT: a short explanation of
 * the device-code setting, a code to enter, a waiting state, then the
 * connected account with its plan and usage. Nothing technical is exposed.
 */
export function ChatGptCard({ status, loading, onChanged }: { status: Status | null; loading: boolean; onChanged: () => void }) {
  const { t, format } = useI18n();
  const c = t.settings.chatgpt;
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>("idle");
  const [code, setCode] = useState<Code | null>(null);
  const [busy, setBusy] = useState<"start" | "cancel" | "disconnect" | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [error, setError] = useState<ClientError | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wasPending = useRef(false);

  const connected = status?.state === "connected";
  const pending = phase === "code" || status?.pendingLogin === true;

  // While a code is out, poll the status every 3 s so the card flips to "connected" on its own.
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => { onChanged(); setNow(Date.now()); }, 3000);
    return () => clearInterval(timer);
  }, [pending, onChanged]);

  useEffect(() => {
    if (pending) wasPending.current = true;
    if (wasPending.current && connected) { wasPending.current = false; setPhase("idle"); setCode(null); toast({ tone: "success", title: c.connectedToast, description: status?.account ?? undefined }); }
    if (wasPending.current && status?.state === "error") { wasPending.current = false; setPhase("idle"); setCode(null); }
  }, [pending, connected, status?.state, status?.account, toast, c.connectedToast]);

  async function start() {
    setBusy("start"); setError(null);
    try { setCode(await postJson<Code>("/api/v1/chatgpt/connect")); setPhase("code"); }
    catch (cause) { setError(toClientError(cause)); }
    finally { setBusy(null); }
  }
  async function cancel() {
    setBusy("cancel");
    try { await postJson("/api/v1/chatgpt/cancel"); } catch { /* cancelling a finished login is fine */ }
    finally { setBusy(null); setPhase("idle"); setCode(null); onChanged(); }
  }
  async function disconnect() {
    setBusy("disconnect"); setError(null);
    try { await requestJson("/api/v1/chatgpt/disconnect", { method: "POST" }); setConfirmDisconnect(false); toast({ tone: "info", title: c.disconnected }); onChanged(); }
    catch (cause) { setError(toClientError(cause)); }
    finally { setBusy(null); }
  }
  async function copy() {
    if (!code) return;
    try { await navigator.clipboard.writeText(code.userCode); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable */ }
  }

  const minutesLeft = code ? Math.max(0, Math.round((new Date(code.expiresAt).getTime() - now) / 60000)) : 0;
  const usage = status?.rateLimits?.primary;
  const errorText = status?.lastError ? c.errors[status.lastError] ?? c.errors.UNKNOWN : null;

  return <Card as="section" className="connection-card" aria-labelledby="conn-chatgpt">
    <CardHeader>
      <div className="connection-identity">
        <span className={`icon-tile ${connected ? "icon-tile-brand" : ""}`.trim()}><Bot aria-hidden="true"/></span>
        <div className="card-header-main"><h3 id="conn-chatgpt" className="card-title">{c.title}</h3><p className="card-description">{c.desc}</p></div>
      </div>
      <ConnectionPill state={status?.state ?? null} loading={loading}/>
    </CardHeader>
    <CardContent>
      {phase === "explain" && <div className="chatgpt-steps">
        <strong>{c.beforeTitle}</strong>
        <ol><li>{c.before1}</li><li>{c.before2}</li></ol>
      </div>}

      {phase === "code" && code && <div className="chatgpt-code" role="status" aria-live="polite">
        <span className="label">{c.codeTitle}</span>
        <div className="chatgpt-code-row">
          <code className="device-code chatgpt-code-value">{code.userCode}</code>
          <Button size="sm" onClick={copy}>{copied ? <Check aria-hidden="true"/> : <Copy aria-hidden="true"/>} {copied ? c.copied : c.copy}</Button>
          <LinkButton size="sm" variant="primary" href={code.verificationUrl} external target="_blank" rel="noopener noreferrer">{c.openPage} <ExternalLink aria-hidden="true"/></LinkButton>
        </div>
        <p className="chatgpt-waiting"><RefreshCw className="spin" aria-hidden="true"/> {c.waiting} <span className="text-muted">· {minutesLeft > 0 ? c.expiresIn(minutesLeft) : c.expired}</span></p>
      </div>}

      {phase === "idle" && <dl className="kv">
        <div><dt>{c.account}</dt><dd>{loading ? <span className="skeleton-line inline" aria-hidden="true"/> : status?.account ?? "—"}</dd></div>
        <div><dt>{c.plan}</dt><dd>{status?.planType ? status.planType.charAt(0).toUpperCase() + status.planType.slice(1) : "—"}</dd></div>
        <div><dt>{c.usage}</dt><dd>{usage && usage.usedPercent !== null ? <span className="chatgpt-usage"><span className="chatgpt-usage-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, usage.usedPercent)}%` }}/></span>{Math.round(usage.usedPercent)} %{usage.windowDurationMins ? ` · ${c.usageWindow(usage.windowDurationMins)}` : ""}{usage.resetsAt ? ` · ${c.resets} ${format.when(usage.resetsAt * 1000)}` : ""}</span> : connected ? c.noUsage : "—"}</dd></div>
      </dl>}

      {errorText && phase === "idle" && status?.state === "error" && <div className="callout callout-danger" role="alert"><X aria-hidden="true"/><div className="callout-body"><strong>{errorText}</strong></div></div>}
      <ErrorState compact error={error}/>
    </CardContent>
    <CardFooter spread>
      <div className="connection-actions">
        {phase === "idle" && <>
          <Button variant={connected ? "secondary" : "primary"} onClick={() => { setError(null); setPhase("explain"); }} disabled={busy !== null || loading}>{connected ? c.reconnect : c.connect} <ExternalLink aria-hidden="true"/></Button>
          {connected && status?.runtime === "codex-user" && <Button variant="ghost" onClick={() => setConfirmDisconnect(true)} disabled={busy !== null}><LogOut aria-hidden="true"/> {c.disconnect}</Button>}
        </>}
        {phase === "explain" && <>
          <Button variant="ghost" onClick={() => setPhase("idle")}>{c.back}</Button>
          <Button variant="primary" onClick={start} disabled={busy === "start"}>{busy === "start" ? "…" : c.continueBtn}</Button>
        </>}
        {phase === "code" && <Button variant="ghost" onClick={cancel} disabled={busy === "cancel"}><X aria-hidden="true"/> {c.cancel}</Button>}
      </div>
    </CardFooter>

    {confirmDisconnect && <Modal title={c.disconnectTitle} description={c.disconnectBody} onClose={() => setConfirmDisconnect(false)} busy={busy === "disconnect"}
      footer={<><Button variant="ghost" onClick={() => setConfirmDisconnect(false)} disabled={busy === "disconnect"}>{t.common.cancel}</Button><Button variant="danger" onClick={disconnect} disabled={busy === "disconnect"}><LogOut aria-hidden="true"/>{busy === "disconnect" ? c.disconnecting : c.disconnect}</Button></>}/>}
  </Card>;
}
