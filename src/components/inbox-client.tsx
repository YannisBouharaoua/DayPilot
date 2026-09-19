"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Inbox, RefreshCw } from "lucide-react";
import { postJson, toClientError, type ClientError } from "@/lib/client/api";
import { ItemCard } from "./ui/item-card";
import { PageHeader } from "./layout/page-header";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { EmptyState, ErrorState, LoadingState } from "./ui/states";
import type { Item } from "./ui/types";
import { useI18n } from "@/lib/i18n/context";

type Filter = "all" | "action" | "fyi";

export function InboxClient({ items, demo }: { items: Item[]; demo: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ClientError | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const visible = items.filter((item) => filter === "all" || (filter === "action" ? item.requiresAction : !item.requiresAction));

  async function scan() {
    setRunning(true); setError(null);
    try { await postJson("/api/v1/inbox/scan"); router.refresh(); }
    catch (cause) { setError(toClientError(cause)); }
    finally { setRunning(false); }
  }

  return <div className="stack stack-lg content-narrow">
    <PageHeader title={t.inbox.title} description={t.inbox.description}
      actions={<Button variant="primary" onClick={scan} disabled={running} aria-busy={running}><RefreshCw className={running ? "spin" : ""} aria-hidden="true"/>{running ? t.inbox.scanning : t.inbox.scan}</Button>}/>
    {running && <Card tone="muted"><CardContent><LoadingState label={demo ? t.inbox.scanningDemo : t.inbox.scanningGmail}/></CardContent></Card>}
    <ErrorState error={error} onRetry={scan}/>
    <Card as="section" aria-labelledby="inbox-items">
      <CardHeader>
        <CardTitle id="inbox-items" count={items.length}>{t.inbox.detected}</CardTitle>
        <div className="segmented" role="tablist" aria-label={t.inbox.filter}>
          {([["all", t.inbox.all], ["action", t.inbox.needsAction], ["fyi", t.inbox.fyi]] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
      </CardHeader>
      <CardContent flush>
        {visible.length ? <div className="rows">{visible.map((item) => <ItemCard key={item.id} item={item}/>)}</div>
          : items.length ? <EmptyState compact icon={Inbox} title={t.inbox.emptyViewTitle} detail={t.inbox.emptyViewDetail}/>
          : <EmptyState icon={Inbox} title={t.inbox.noneTitle} detail={demo ? t.inbox.noneDetailDemo : t.inbox.noneDetail} action={<Button variant="primary" onClick={scan} disabled={running}>{t.inbox.scan}</Button>}/>}
      </CardContent>
    </Card>
  </div>;
}
