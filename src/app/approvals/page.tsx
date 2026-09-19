import { Suspense } from "react";
import { db } from "@/lib/db";
import { ApprovalsBoard } from "@/components/approvals/approvals-board";
import { serialize } from "@/lib/serialize";
import { demoPendingFilter } from "@/lib/runtime/mode";
import { currentUserId } from "@/lib/auth/user";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function ApprovalsPage() {
  const actions = await db.pendingAction.findMany({ where: { userId: await currentUserId(), ...demoPendingFilter() }, orderBy: { createdAt: "desc" }, take: 200 });
  return <Suspense fallback={null}><ApprovalsBoard actions={serialize(actions)}/></Suspense>;
}
