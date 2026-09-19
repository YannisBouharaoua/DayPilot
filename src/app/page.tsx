import { db } from "@/lib/db";
import { buildBriefSections } from "@/lib/analysis/sections";
import { currentConversation, listMessages } from "@/lib/agent/chat";
import { demoItemFilter, demoPendingFilter, isDemoMode } from "@/lib/runtime/mode";
import { serialize } from "@/lib/serialize";
import { currentUserId } from "@/lib/auth/user";
import { resolveLocale } from "@/lib/i18n/server";
import { ChatClient } from "@/components/chat/chat-client";
import { ChatRail } from "@/components/chat/chat-rail";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Home = the conversation. The rail on the right shows what is waiting, straight from the database. */
export default async function Home() {
  const userId = await currentUserId();
  const locale = await resolveLocale(userId);
  const conversation = await currentConversation(userId);
  const [messages, items, tasks, pending, user] = await Promise.all([
    listMessages(userId, conversation.id),
    db.actionItem.findMany({ where: { userId, ...demoItemFilter() }, orderBy: [{ requiresAction: "desc" }, { deadline: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 30 }),
    db.task.findMany({ where: { userId, status: { not: "DONE" } }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 30 }),
    db.pendingAction.findMany({ where: { userId, ...demoPendingFilter() }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.user.findUnique({ where: { id: userId }, select: { name: true } }),
  ]);
  // The migration named the local owner "Local owner"; only a name the user typed is used to greet them.
  const name = user?.name && user.name !== "Local owner" ? user.name : null;
  const referenced = new Set(messages.flatMap((message) => message.meta.proposalIds ?? []));
  const missing = [...referenced].filter((id) => !pending.some((action) => action.id === id));
  const extra = missing.length ? await db.pendingAction.findMany({ where: { userId, id: { in: missing } } }) : [];
  const proposals = [...pending, ...extra].filter((action) => referenced.has(action.id));
  const sections = buildBriefSections({ items, tasks, events: [], pending });
  const awaiting = pending.filter((action) => action.status === "PENDING_APPROVAL");

  return <div className="chat-layout">
    <ChatClient initialMessages={messages} initialProposals={serialize(proposals)} demo={isDemoMode()} name={name} waiting={sections.find((section) => section.id === "attention")?.items.length ?? 0}/>
    <ChatRail sections={sections} awaiting={serialize(awaiting)} openTasks={tasks.length} locale={locale}/>
  </div>;
}
