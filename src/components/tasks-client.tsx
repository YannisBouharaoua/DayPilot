"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle, Clock3, ListTodo } from "lucide-react";
import { requestJson, toClientError, type ClientError } from "@/lib/client/api";
import { useI18n } from "@/lib/i18n/context";
import { PriorityBadge } from "./ui/badges";
import { Badge } from "./ui/badge";
import { PageHeader } from "./layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { EmptyState, ErrorState } from "./ui/states";
import type { Task } from "./ui/types";

export function TasksClient({ tasks }: { tasks: Task[] }) {
  const router = useRouter();
  const { t, format } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ClientError | null>(null);
  const open = tasks.filter((task) => task.status !== "DONE");
  const done = tasks.filter((task) => task.status === "DONE");

  async function toggle(task: Task) {
    setBusy(task.id); setError(null);
    try {
      await requestJson(`/api/v1/tasks/${task.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: task.status === "DONE" ? "TODO" : "DONE" }) });
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { setBusy(null); }
  }

  const row = (task: Task) => {
    const isDone = task.status === "DONE";
    return <div className={`row task-row ${isDone ? "done" : ""}`.trim()} key={task.id}>
      <button type="button" className={`task-check ${isDone ? "checked" : ""}`.trim()} aria-label={isDone ? t.tasks.reopen(task.title) : t.tasks.complete(task.title)} aria-pressed={isDone} onClick={() => toggle(task)} disabled={busy === task.id}>{isDone ? <Check aria-hidden="true"/> : <Circle aria-hidden="true"/>}</button>
      <div className="row-main">
        <span className="row-title">{task.title}</span>
        {task.description && <p className="row-text">{task.description}</p>}
        <div className="row-meta">
          <Badge tone={isDone ? "success" : task.status === "IN_PROGRESS" ? "info" : "neutral"}>{t.tasks.statuses[task.status] ?? task.status.replaceAll("_", " ")}</Badge>
          {task.dueAt && <span className="chip"><Clock3 aria-hidden="true"/> {t.common.due} {format.deadline(task.dueAt)}</span>}
        </div>
      </div>
      <div className="row-end"><PriorityBadge priority={task.priority}/></div>
    </div>;
  };

  return <div className="stack stack-lg content-narrow">
    <PageHeader title={t.tasks.title} description={t.tasks.description}/>
    <ErrorState error={error}/>
    <Card as="section" aria-labelledby="open-tasks">
      <CardHeader><CardTitle id="open-tasks" count={open.length}>{t.tasks.open}</CardTitle></CardHeader>
      <CardContent flush>
        {open.length ? <div className="rows">{open.map(row)}</div> : <EmptyState icon={ListTodo} title={t.tasks.noneTitle} detail={t.tasks.noneDetail}/>}
      </CardContent>
    </Card>
    {done.length > 0 && <Card as="section" aria-labelledby="done-tasks">
      <CardHeader><CardTitle id="done-tasks" count={done.length}>{t.tasks.done}</CardTitle></CardHeader>
      <CardContent flush><div className="rows">{done.map(row)}</div></CardContent>
    </Card>}
  </div>;
}
