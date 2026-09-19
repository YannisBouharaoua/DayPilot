import { db } from "@/lib/db";
import { serialize } from "@/lib/serialize";
import { TasksClient } from "@/components/tasks-client";
import { currentUserId } from "@/lib/auth/user";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function TasksPage() {
  const tasks = await db.task.findMany({ where: { userId: await currentUserId() }, orderBy: [{ status: "asc" }, { dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] });
  return <TasksClient tasks={serialize(tasks)}/>;
}
