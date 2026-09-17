import { db } from "@/lib/db";
import { DashboardClient } from "@/components/dashboard-client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function Home() {
  const [items, tasks, pending] = await Promise.all([
    db.actionItem.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    db.task.findMany({ where: { status: { not: "DONE" } }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.pendingAction.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  return <DashboardClient initial={JSON.parse(JSON.stringify({ items, tasks, pending }))}/>;
}
