import { db } from "@/lib/db";
import { InboxClient } from "@/components/inbox-client";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function InboxPage() {
  const items = await db.actionItem.findMany({ where: { sourceType: "email" }, orderBy: { createdAt: "desc" } });
  return <InboxClient items={JSON.parse(JSON.stringify(items))}/>;
}
