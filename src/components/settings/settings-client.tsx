"use client";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Code2, ExternalLink, Lock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import type { ConnectivityStatus, ServiceStatus } from "@/lib/status/connections";
import { postJson, requestJson, toClientError, type ClientError } from "@/lib/client/api";
import { PageHeader } from "@/components/layout/page-header";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { ErrorState, SuccessNote } from "@/components/ui/states";
import { ConnectionCard, ConnectionPill } from "./connection-card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n/context";
import { LocaleSwitch } from "@/components/ui/locale-switch";
import { ProfileForm } from "./profile-form";
import { ChatGptCard } from "./chatgpt-card";

function ServiceRow({ icon, label, status }: { icon: React.ReactNode; label: string; status: ServiceStatus | null }) {
  return <div className="service-row">{icon}<span className="service-name">{label}</span><span className="service-detail truncate">{status?.error ?? status?.detail ?? ""}</span><ConnectionPill state={status?.state ?? null} loading={!status}/></div>;
}

export function SettingsClient() {
  const params = useSearchParams();
  const { t, format } = useI18n();
  const [status, setStatus] = useState<ConnectivityStatus | null>(null);
  const [error, setError] = useState<ClientError | null>(null);
  const [busy, setBusy] = useState<"google" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const googleKey = params.get("google") ?? "";
  const googleMessage = t.settings.googleMessages[googleKey] ? { ok: googleKey === "connected", text: t.settings.googleMessages[googleKey] } : null;

  const refresh = useCallback(async (fresh = false) => {
    setRefreshing(true);
    try { setStatus(await requestJson<ConnectivityStatus>(`/api/v1/status${fresh ? "?fresh=1" : ""}`)); }
    catch (cause) { setError(toClientError(cause)); }
    finally { setRefreshing(false); }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => { void refresh(); }, 0);
    const timer = setInterval(() => { void refresh(); }, 20000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [refresh]);

  async function disconnectGoogle() {
    setBusy("google"); setError(null);
    try { await postJson("/api/google/disconnect"); await refresh(true); }
    catch (cause) { setError(toClientError(cause)); }
    finally { setBusy(null); }
  }

  const google = status?.google ?? null;
  const runtime = status?.runtime ?? null;

  const googleConnected = google?.state === "connected";

  return <div className="stack stack-lg">
    <PageHeader title={t.settings.title} description={t.settings.description}
      actions={<Button onClick={() => refresh(true)} disabled={refreshing}><RefreshCw className={refreshing ? "spin" : ""} aria-hidden="true"/>{refreshing ? t.settings.checking : t.settings.check}</Button>}/>
    {googleMessage && (googleMessage.ok ? <SuccessNote>{googleMessage.text}</SuccessNote> : <ErrorState error={{ message: googleMessage.text, retryable: false }}/>)}
    <ErrorState error={error} onRetry={() => { setError(null); void refresh(true); }}/>

    <section aria-labelledby="settings-profile" className="stack">
      <SectionHeader id="settings-profile" title={t.settings.profile} subtitle={t.settings.profileSub}/>
      <div className="grid grid-stretch">
        <Card as="div" className="col-6"><CardHeader><CardTitle small>{t.settings.name}</CardTitle></CardHeader><CardContent><ProfileForm/></CardContent></Card>
        <Card as="div" className="col-6"><CardHeader><CardTitle small description={t.settings.languageSub}>{t.settings.language}</CardTitle></CardHeader><CardContent><LocaleSwitch/></CardContent></Card>
      </div>
    </section>

    <section aria-labelledby="settings-connections" className="stack">
      <SectionHeader id="settings-connections" title={t.settings.connections} subtitle={t.settings.connectionsSub}/>
      <div className="grid grid-stretch">
        <div className="col-6">
          <ChatGptCard status={status ? { ...status.codex, runtime: status.agentRuntime } : null} loading={!status} onChanged={() => { void refresh(); }}/>
        </div>
        <div className="col-6">
          <ConnectionCard icon={<Mail aria-hidden="true"/>} title={t.settings.google} description={t.settings.googleDesc} state={google?.state ?? null} loading={!status}
            rows={[{ label: t.settings.connectedAccount, value: google?.email ?? "—" }, { label: t.settings.status, value: google?.error ?? google?.detail ?? "—" }]}
            actions={<>
              <LinkButton variant={googleConnected ? "secondary" : "primary"} href="/api/google/connect" aria-disabled={google?.configured === false}>{googleConnected ? t.settings.reconnect : t.settings.connectGoogle} <ExternalLink aria-hidden="true"/></LinkButton>
              {google?.email && <Button variant="ghost" onClick={disconnectGoogle} disabled={busy === "google"}>{busy === "google" ? t.settings.disconnecting : t.settings.disconnect}</Button>}
            </>}>
            <div className="service-list">
              <ServiceRow icon={<Mail aria-hidden="true"/>} label={t.settings.gmail} status={status?.gmail ?? null}/>
              <ServiceRow icon={<CalendarDays aria-hidden="true"/>} label={t.settings.calendar} status={status?.calendar ?? null}/>
            </div>
            {google && !google.configured && <p className="field-hint">{t.settings.googleEnv} <code>.env.local</code>. {t.settings.googleEnvSee} <code>docs/GOOGLE_SETUP.md</code>.</p>}
          </ConnectionCard>
        </div>
      </div>
    </section>

    <section aria-labelledby="settings-policies" className="stack">
      <SectionHeader id="settings-policies" title={t.settings.privacySafety} subtitle={t.settings.privacySafetySub}/>
      <div className="grid grid-stretch">
        <Card as="div" className="col-6">
          <CardHeader><CardTitle small>{t.settings.privacy}</CardTitle></CardHeader>
          <CardContent flush>
            <div className="rows rows-static">
              <div className="row row-static"><span className="icon-tile"><Lock aria-hidden="true"/></span><div className="row-main"><span className="row-title">{t.settings.localFirst}</span><p className="row-text">{t.settings.localFirstDesc}</p></div></div>
              <div className="row row-static"><span className="icon-tile"><Mail aria-hidden="true"/></span><div className="row-main"><span className="row-title">{t.settings.emailData}</span><p className="row-text">{t.settings.emailDataDesc}</p></div></div>
            </div>
          </CardContent>
        </Card>
        <Card as="div" className="col-6">
          <CardHeader><CardTitle small>{t.settings.safety}</CardTitle></CardHeader>
          <CardContent flush>
            <div className="rows rows-static">
              <div className="row row-static"><span className="icon-tile icon-tile-brand"><ShieldCheck aria-hidden="true"/></span><div className="row-main"><span className="row-title">{t.settings.approvalFirst} <Badge tone="brand">{t.settings.alwaysOn}</Badge></span><p className="row-text">{t.settings.approvalFirstDesc}</p></div></div>
              <div className="row row-static"><span className="icon-tile"><Mail aria-hidden="true"/></span><div className="row-main"><span className="row-title">{t.settings.draftDefault}</span><p className="row-text">{t.settings.draftDefaultDesc}</p></div></div>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>

    <section aria-labelledby="settings-developer" className="stack">
      <SectionHeader id="settings-developer" title={t.settings.developer}/>
      <Card>
        <CardContent>
          <dl className="kv">
            <div><dt>{t.settings.demoMode}</dt><dd>{runtime ? (runtime.demo ? t.settings.demoOn : t.settings.demoOff) : "—"}</dd></div>
            <div><dt>{t.settings.localMode}</dt><dd>{runtime ? (runtime.localMode ? t.settings.localOn : t.settings.off) : "—"}</dd></div>
            <div><dt>{t.settings.environment}</dt><dd>{runtime?.environment ?? "—"}</dd></div>
            <div><dt>{t.settings.version}</dt><dd>{runtime?.version ?? "—"}</dd></div>
            <div><dt>{t.settings.lastCheck}</dt><dd>{status ? format.when(status.checkedAt) : "—"}</dd></div>
          </dl>
          <p className="field-hint developer-hint"><Code2 aria-hidden="true"/> {t.settings.toggleDemo} <code>DAYPILOT_DEMO</code> (<code>.env.local</code>), {t.settings.toggleDemoThen}</p>
        </CardContent>
      </Card>
    </section>
  </div>;
}
