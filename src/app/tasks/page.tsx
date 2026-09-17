import { db } from "@/lib/db";
import { TasksClient } from "@/components/tasks-client";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function TasksPage() {
  const tasks = await db.task.findMany({ orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }] });
  return <TasksClient tasks={JSON.parse(JSON.stringify(tasks))}/>;
}
