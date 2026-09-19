import { db } from "@/lib/db";
import { agentRuntime, type AgentRuntimeEvent } from "./runtime";
import { buildPrompt } from "./prompt";
import { resolveEmailIntent } from "./intent";
import { openAgentThread, runDailyBrief, briefPhaseLabelsFor, type BriefPhase } from "@/lib/analysis/brief";
import { languageName } from "@/lib/analysis/brief-phases";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/types";
import type { BriefSection } from "@/lib/analysis/sections";
import { dispatchTool, type CalendarEvent } from "@/lib/tools/registry";
import { demoItemFilter, demoPendingFilter, isDemoMode } from "@/lib/runtime/mode";
import { errorPayload, type ErrorPayload } from "@/lib/errors/app-error";
import { formatDeadline, formatWhen } from "@/lib/format/dates";
import { serialize } from "@/lib/serialize";
import type { PendingAction } from "@/generated/prisma/client";

/**
 * The main chat. One conversation is active at a time; each turn is stored
 * as a pair of ChatMessage rows so the thread survives reloads, and the
 * Codex thread id lives on the Conversation so follow-up questions keep
 * their context. Writes never happen here: the agent only proposes.
 */
export type MessageMeta = { activity?: string[]; proposalIds?: string[]; model?: string; sections?: BriefSection[]; error?: ErrorPayload };
/** `pending` marks an assistant reply still being produced (async turns); clients poll until it becomes message/brief/error. */
export type ChatMessageDTO = { id: string; role: "user" | "assistant"; kind: "message" | "brief" | "error" | "pending"; content: string; meta: MessageMeta; createdAt: string };
export type PendingDTO = ReturnType<typeof serialize<PendingAction>>;

export type ChatEvent =
  | { type: "user"; message: ChatMessageDTO }
  | { type: "activity"; label: string }
  | { type: "delta"; text: string }
  | { type: "proposal"; action: PendingDTO }
  | { type: "done"; message: ChatMessageDTO; proposals: PendingDTO[] }
  | { type: "error"; error: ErrorPayload };

type Emit = (event: ChatEvent) => void;

export function toMessageDTO(row: { id: string; role: string; kind: string; content: string; meta: string | null; createdAt: Date }): ChatMessageDTO {
  let meta: MessageMeta = {};
  try { meta = row.meta ? (JSON.parse(row.meta) as MessageMeta) : {}; } catch { meta = {}; }
  const kind = row.kind === "brief" || row.kind === "error" || row.kind === "pending" ? row.kind : "message";
  return { id: row.id, role: row.role === "user" ? "user" : "assistant", kind, content: row.content, meta, createdAt: row.createdAt.toISOString() };
}

export async function currentConversation(userId: string) {
  const latest = await db.conversation.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" } });
  return latest ?? db.conversation.create({ data: { userId } });
}

export async function newConversation(userId: string) {
  return db.conversation.create({ data: { userId } });
}

export async function listMessages(userId: string, conversationId: string) {
  const rows = await db.chatMessage.findMany({ where: { conversationId, conversation: { userId } }, orderBy: { createdAt: "asc" }, take: 200 });
  return rows.map(toMessageDTO);
}

/** Proposals created for this user while a turn was running, i.e. the ones this reply refers to. */
async function proposalsSince(userId: string, startedAt: Date) {
  return db.pendingAction.findMany({ where: { userId, createdAt: { gte: startedAt }, ...demoPendingFilter() }, orderBy: { createdAt: "asc" } });
}

const briefPatterns = [
  /^\/brief\b/i,
  /\b(daily|morning) brief(ing)?\b/i,
  /\brun (my |the )?brief\b/i,
  /\bwhat needs my attention\b/i,
  /\bbrief(ing)? (du jour|de la journée)\b/i,
  /\bqu.est.ce qui (m.attend|demande mon attention)\b/i,
  /\brésume (ma journée|mon inbox|ma boîte)\b/i,
  /\b(fais|lance|donne)(-moi)? (mon |le |un )?brief\b/i,
];
export function isBriefRequest(text: string) {
  return briefPatterns.some((pattern) => pattern.test(text.normalize("NFKC")));
}

const toolLabels: Record<Locale, Record<string, string>> = {
  en: {
    search_emails: "Searching Gmail…", read_email: "Reading an email…", get_calendar_events: "Checking your calendar…",
    find_free_slots: "Looking for free slots…", list_tasks: "Listing your tasks…", read_document: "Reading a document…",
    create_task: "Preparing a task proposal…", create_email_draft: "Preparing a draft proposal…", send_email: "Preparing an email proposal…",
    create_calendar_event: "Preparing an event proposal…", update_calendar_event: "Preparing an event update…", delete_calendar_event: "Preparing an event deletion…",
  },
  fr: {
    search_emails: "Recherche dans Gmail…", read_email: "Lecture d'un email…", get_calendar_events: "Consultation de l'agenda…",
    find_free_slots: "Recherche de créneaux libres…", list_tasks: "Liste des tâches…", read_document: "Lecture d'un document…",
    create_task: "Préparation d'une proposition de tâche…", create_email_draft: "Préparation d'un brouillon…", send_email: "Préparation d'un envoi d'email…",
    create_calendar_event: "Préparation d'un événement…", update_calendar_event: "Préparation d'une modification d'événement…", delete_calendar_event: "Préparation d'une suppression d'événement…",
  },
};

/** Human label for a tool the agent started using. */
function activityFor(event: AgentRuntimeEvent, locale: Locale): string | null {
  if (event.type !== "tool" || event.phase !== "started") return null;
  const generic = locale === "fr" ? { using: "Utilisation de", working: "En cours…" } : { using: "Using", working: "Working…" };
  return toolLabels[locale][event.name] ?? (event.name ? `${generic.using} ${event.name.replaceAll("_", " ")}…` : generic.working);
}

async function liveTurn(userId: string, text: string, threadId: string | null, emit: Emit, locale: Locale, conversationId: string) {
  const emailIntent = resolveEmailIntent(text);
  const opened = await openAgentThread(userId, emailIntent, threadId, conversationId);
  const instruction = buildPrompt({
    userRequest: text,
    task: [
      `Answer the user's request as their personal operations assistant, in concise Markdown. The interface language is ${languageName[locale]}: answer in ${languageName[locale]} unless the user clearly writes in another language.`,
      "Use the IRO read tools (search_emails, read_email, get_calendar_events, find_free_slots, list_tasks, read_document) whenever the answer depends on their mailbox, calendar, tasks or documents. Never guess: if you did not read it through a tool, say so.",
      "Cite the source of each fact (sender and subject, event title, document name).",
      "Only propose a write (task, draft, email, calendar change) when the user asked for one; describe the proposal in one line and remind them it waits for their approval in IRO.",
      `Email intent for this request is "${emailIntent}": ${emailIntent === "send" ? "sending was explicitly requested" : "propose drafts, never send_email"}.`,
    ].join(" "),
  });
  const activity: string[] = [];
  const result = await agentRuntime().runTurn(opened.threadId, instruction, (event) => {
    if (event.type === "delta") { emit({ type: "delta", text: event.text }); return; }
    const label = activityFor(event, locale);
    if (label) { activity.push(label); emit({ type: "activity", label }); }
  }, { userId, conversationId });
  return { text: result.text, model: opened.model, threadId: opened.threadId, activity };
}

const demoCopy = {
  en: { tasks: "### Open tasks", due: "due", noTasks: "- No open tasks.", week: "### Next 7 days", nothing: "- Nothing scheduled.", inbox: "### From your inbox", fyi: " *(FYI)*", noItems: "- Nothing detected yet. Ask me to run a brief to scan the demo inbox.", footer: "_Demo mode: replies are built from the demo fixtures, not from a model. Ask for a **daily brief** to see the full flow._" },
  fr: { tasks: "### Tâches ouvertes", due: "échéance", noTasks: "- Aucune tâche ouverte.", week: "### Les 7 prochains jours", nothing: "- Rien de prévu.", inbox: "### Dans votre boîte mail", fyi: " *(pour info)*", noItems: "- Rien de détecté pour l'instant. Demandez-moi un brief pour analyser la boîte de démo.", footer: "_Mode démo : les réponses viennent des fixtures, pas d'un modèle. Demandez un **brief du jour** pour voir le parcours complet._" },
} satisfies Record<Locale, Record<string, string>>;

/** Grounded, deterministic replies so the chat is usable without a model. */
async function demoTurn(userId: string, text: string, emit: Emit, locale: Locale) {
  const lower = text.toLowerCase();
  const activity: string[] = [];
  const lines: string[] = [];
  const c = demoCopy[locale];
  const labels = toolLabels[locale];
  const dates = { intl: locale === "fr" ? "fr-FR" : "en-US", labels: locale === "fr" ? { today: "Aujourd'hui", tomorrow: "Demain", yesterday: "Hier", overdue: "en retard" } : { today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday", overdue: "overdue" } };
  const step = (label: string) => { activity.push(label); emit({ type: "activity", label }); };
  if (/\b(task|tâche|todo)/i.test(lower)) {
    step(labels.list_tasks);
    const tasks = await db.task.findMany({ where: { userId, status: { not: "DONE" } }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }], take: 10 });
    lines.push(c.tasks, ...(tasks.length ? tasks.map((task) => `- **${task.title}**${task.dueAt ? ` — ${c.due} ${formatDeadline(task.dueAt, new Date(), dates)}` : ""}`) : [c.noTasks]));
  } else if (/\b(calendar|agenda|event|meeting|rendez|today|aujourd)/i.test(lower)) {
    step(labels.get_calendar_events);
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    const events = await dispatchTool("get_calendar_events", { start: start.toISOString(), end: end.toISOString() }, { userId }) as CalendarEvent[];
    lines.push(c.week, ...(events.length ? events.map((event) => `- **${event.title}** — ${formatWhen(event.start, new Date(), dates)}${event.location ? ` · ${event.location}` : ""}`) : [c.nothing]));
  } else {
    step(labels.search_emails);
    const items = await db.actionItem.findMany({ where: { userId, sourceType: "email", ...demoItemFilter() }, orderBy: [{ requiresAction: "desc" }, { createdAt: "desc" }], take: 10 });
    lines.push(c.inbox, ...(items.length ? items.map((item) => `- **${item.summary}** — ${item.reason}${item.requiresAction ? "" : c.fyi}`) : [c.noItems]));
  }
  lines.push("", c.footer);
  const content = lines.join("\n");
  emit({ type: "delta", text: content });
  return { text: content, model: "Demo fixture engine", threadId: null, activity };
}

/**
 * Starts a turn for a client that cannot hold a streaming connection (mobile):
 * stores the user message and an empty `pending` assistant message right
 * away, so `listMessages` shows the turn in flight; `runChatTurn` then fills
 * that row in when it finishes.
 */
export async function beginAsyncTurn(userId: string, text: string) {
  const conversation = await currentConversation(userId);
  const userRow = await db.chatMessage.create({ data: { conversationId: conversation.id, role: "user", content: text } });
  const pending = await db.chatMessage.create({ data: { conversationId: conversation.id, role: "assistant", kind: "pending", content: "", meta: JSON.stringify({ activity: [] }) } });
  await db.conversation.update({ where: { id: conversation.id }, data: { title: conversation.title ?? text.slice(0, 80) } });
  return { conversationId: conversation.id, userMessage: toMessageDTO(userRow), pendingMessage: toMessageDTO(pending) };
}

export type TurnOptions = {
  /** Reuse rows created by `beginAsyncTurn` instead of creating new ones. */
  resume?: { userMessageId: string; pendingMessageId: string };
  /** Language of activity labels, demo replies and the brief; defaults to the interface default. */
  locale?: Locale;
};

export async function runChatTurn(userId: string, text: string, emit: Emit, options: TurnOptions = {}) {
  const conversation = await currentConversation(userId);
  const startedAt = new Date();
  const locale = options.locale ?? DEFAULT_LOCALE;
  const pendingId = options.resume?.pendingMessageId ?? null;
  const userRow = options.resume
    ? await db.chatMessage.findUniqueOrThrow({ where: { id: options.resume.userMessageId } })
    : await db.chatMessage.create({ data: { conversationId: conversation.id, role: "user", content: text } });
  emit({ type: "user", message: toMessageDTO(userRow) });
  if (!options.resume) await db.conversation.update({ where: { id: conversation.id }, data: { title: conversation.title ?? text.slice(0, 80) } });
  // Async turns keep their activity trail in the pending row so polling clients can show progress.
  const trail: string[] = [];
  const forward = emit;
  const track = (event: ChatEvent) => {
    forward(event);
    if (event.type === "activity" && pendingId) { trail.push(event.label); void db.chatMessage.update({ where: { id: pendingId }, data: { meta: JSON.stringify({ activity: trail }) } }).catch(() => undefined); }
  };
  emit = track;

  try {
    let content: string;
    let kind: "message" | "brief" = "message";
    let meta: MessageMeta = {};
    let threadId = conversation.threadId;

    if (isBriefRequest(text)) {
      kind = "brief";
      const activity: string[] = [];
      const phaseLabels = briefPhaseLabelsFor(locale);
      const brief = await runDailyBrief(userId, text, (phase: BriefPhase) => { activity.push(phaseLabels[phase]); emit({ type: "activity", label: phaseLabels[phase] }); }, { threadId, locale, conversationId: conversation.id });
      content = brief.narrative;
      threadId = brief.threadId ?? threadId;
      emit({ type: "delta", text: content });
      meta = { activity, model: brief.model, sections: brief.sections };
    } else if (isDemoMode()) {
      const result = await demoTurn(userId, text, emit, locale);
      content = result.text; meta = { activity: result.activity, model: result.model };
    } else {
      const result = await liveTurn(userId, text, threadId, emit, locale, conversation.id);
      content = result.text; threadId = result.threadId; meta = { activity: result.activity, model: result.model };
    }

    const proposals = serialize(await proposalsSince(userId, startedAt));
    for (const action of proposals) emit({ type: "proposal", action });
    meta.proposalIds = proposals.map((action) => action.id);
    const data = { conversationId: conversation.id, role: "assistant", kind, content, meta: JSON.stringify(meta) };
    const row = pendingId ? await db.chatMessage.update({ where: { id: pendingId }, data }) : await db.chatMessage.create({ data });
    if (threadId !== conversation.threadId) await db.conversation.update({ where: { id: conversation.id }, data: { threadId } });
    else await db.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
    emit({ type: "done", message: toMessageDTO(row), proposals });
  } catch (cause) {
    const error = errorPayload(cause);
    const data = { conversationId: conversation.id, role: "assistant", kind: "error", content: error.error, meta: JSON.stringify({ error }) };
    await (pendingId ? db.chatMessage.update({ where: { id: pendingId }, data }) : db.chatMessage.create({ data })).catch(() => undefined);
    emit({ type: "error", error });
  }
}
