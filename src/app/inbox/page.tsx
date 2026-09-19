import { db } from "@/lib/db";
import { InboxClient } from "@/components/inbox-client";
import { demoItemFilter, isDemoMode } from "@/lib/runtime/mode";
import { serialize } from "@/lib/serialize";
import { currentUserId } from "@/lib/auth/user";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function InboxPage() {
  const items = await db.actionItem.findMany({ where: { userId: await currentUserId(), sourceType: "email", ...demoItemFilter() }, orderBy: { createdAt: "desc" } });
  return <InboxClient items={serialize(items)} demo={isDemoMode()}/>;
}
