import { db } from "@/lib/db";
import { ActionsBoard } from "@/components/actions-board";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function ActionsPage() {
  const actions = await db.pendingAction.findMany({ orderBy: { createdAt: "desc" } });
  return <ActionsBoard actions={JSON.parse(JSON.stringify(actions))}/>;
}
