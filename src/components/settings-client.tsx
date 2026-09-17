"use client";
import { useCallback, useEffect, useState } from "react";
import { Bot, ExternalLink, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { PageHeading } from "./ui";

type CodexStatus = { connected: boolean; account: string | null; model: string | null; error?: string };
type GoogleStatus = { connected: boolean; email: string | null; demo: boolean; configured: boolean };
export function SettingsClient() {
  const [codex, setCodex] = useState<CodexStatus | null>(null);
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [authUrl, setAuthUrl] = useState("");
  const [device, setDevice] = useState<{ verificationUrl: string; userCode: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const [codexResult, googleResult] = await Promise.all([fetch("/api/codex/status"), fetch("/api/google/status")]);
    setCodex(await codexResult.json()); setGoogle(await googleResult.json());
  }, []);
  useEffect(() => { const initial = setTimeout(() => { void refresh(); }, 0); const timer = setInterval(() => { void refresh(); }, 15000); return () => { clearTimeout(initial); clearInterval(timer); }; }, [refresh]);
  async function connect(mode: "browser" | "device") {
    setBusy(true); setError(""); setDevice(null); setAuthUrl("");
    try { const response = await fetch("/api/codex/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); if (result.authUrl) setAuthUrl(result.authUrl); else if (result.verificationUrl) setDevice(result); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Connection failed"); }
    finally { setBusy(false); }
  }
  return <><PageHeading eyebrow="PREFERENCES / CONNECTIONS" title="Settings" description="Connect your own accounts. Credentials remain on the server side."/><div className="settings-grid"><section className="connection-card"><div className="connection-top"><div className="connection-icon ai"><Bot size={24}/></div><span className={`connection-status ${codex?.connected ? "connected" : ""}`}><span className="status-dot"/>{codex?.connected ? "Connected" : "Disconnected"}</span></div><h2>ChatGPT / Codex</h2><p>Codex App Server analyzes sources and prepares grounded actions.</p><dl><div><dt>Account</dt><dd>{codex?.account ?? "—"}</dd></div><div><dt>Active model</dt><dd>{codex?.model ?? "—"}</dd></div></dl><div className="connection-actions"><button className="primary-button" onClick={() => connect("browser")} disabled={busy}>{codex?.connected ? "Reconnect" : "Connect"}<ExternalLink size={15}/></button><button className="ghost-button" onClick={() => connect("device")} disabled={busy}>Use device code</button></div>{authUrl && <div className="connect-help">Open the official ChatGPT sign-in page: <a href={authUrl} target="_blank" rel="noopener noreferrer">Continue to sign in <ExternalLink size={13}/></a></div>}{device && <div className="connect-help">Visit <a href={device.verificationUrl} target="_blank" rel="noopener noreferrer">{device.verificationUrl}</a> and enter code <strong>{device.userCode}</strong>.</div>}{codex?.error && <p className="muted-small">{codex.error}</p>}</section><section className="connection-card"><div className="connection-top"><div className="connection-icon google"><Mail size={23}/></div><span className={`connection-status ${google?.connected ? "connected" : ""}`}><span className="status-dot"/>{google?.connected ? "Connected" : "Disconnected"}</span></div><h2>Google</h2><p>Read Gmail and Calendar. Drafts and events are created only after approval.</p><dl><div><dt>Services</dt><dd>Gmail + Calendar</dd></div><div><dt>Account</dt><dd>{google?.email ?? "—"}</dd></div></dl><div className="connection-actions"><a className="primary-button" href="/api/google/connect">{google?.connected ? "Reconnect Google" : "Connect Google"}<ExternalLink size={15}/></a></div>{!google?.configured && <p className="muted-small">Add Google OAuth credentials and an encryption key to <code>.env.local</code> first. See <code>docs/GOOGLE_SETUP.md</code>.</p>}</section></div><section className="settings-info"><div><ShieldCheck size={21}/><div><strong>Approval by design</strong><p>External writes pass through a stored PendingAction before execution.</p></div></div><div><RefreshCw size={21}/><div><strong>Demo mode</strong><p>{google?.demo ? "Enabled. Fictional sources and simulated Google writes are active." : "Disabled. Live Google sources are active."} Set <code>DAYPILOT_DEMO</code> in <code>.env.local</code>.</p></div></div></section>{error && <div className="error-box">{error}</div>}</>;
}
