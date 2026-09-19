import { db } from "@/lib/db";
import { classifyDocument, classifyEmail } from "./classification";
import { saveAnalysis } from "./process";
import { buildBriefSections, type BriefSection } from "./sections";
import { actions } from "@/lib/actions/service";
import { agentRuntime } from "@/lib/agent/runtime";
import { buildPrompt } from "@/lib/agent/prompt";
import { resolveEmailIntent } from "@/lib/agent/intent";
import { documentSource, gmailSource } from "@/lib/sources/reference";
import { dispatchTool, type Email, type CalendarEvent } from "@/lib/tools/registry";
import { demoDocumentFilter, demoItemFilter, demoPendingFilter, isDemoMode } from "@/lib/runtime/mode";
import { briefHeadings, languageName, type BriefPhase } from "./brief-phases";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/types";

export { briefPhaseLabels, briefPhaseLabelsFor, type BriefPhase } from "./brief-phases";
export type ProgressReporter = (phase: BriefPhase) => void;

async function analyzeEmail(userId: string, email: Email) {
  const existing = await db.processedSource.findUnique({ where: { userId_sourceType_sourceId: { userId, sourceType: "email", sourceId: email.id } } });
  if (existing) return;
  const analysis = await classifyEmail(email, isDemoMode(), userId);
  await saveAnalysis(userId, "email", email.id, analysis, gmailSource(email));
}

export async function scanInbox(userId: string) {
  const emails = await dispatchTool("search_emails", { query: isDemoMode() ? "" : "in:inbox newer_than:30d", maxResults: isDemoMode() ? 3 : 10 }, { userId }) as Email[];
  for (const email of emails) await analyzeEmail(userId, email);
  return db.actionItem.findMany({ where: { userId, sourceType: "email", ...demoItemFilter() }, orderBy: { createdAt: "desc" } });
}

async function analyzeDocuments(userId: string) {
  const documents = await db.document.findMany({ where: { userId, ...demoDocumentFilter() }, orderBy: { createdAt: "desc" }, take: 20 });
  for (const document of documents) {
    const existing = await db.processedSource.findUnique({ where: { userId_sourceType_sourceId: { userId, sourceType: "document", sourceId: document.id } } });
    if (existing) continue;
    const analysis = await classifyDocument(document.extractedText, document.createdAt, isDemoMode(), userId);
    await saveAnalysis(userId, "document", document.id, analysis, documentSource(document));
  }
}

async function proposeOnce(userId: string, toolName: string, args: unknown, explanation: string, sourceRef: object | null) {
  const argumentsJson = JSON.stringify(args);
  const existing = await db.pendingAction.findFirst({ where: { userId, toolName, arguments: argumentsJson } });
  return existing ?? actions.propose(toolName, args, explanation, { requestedBy: "agent", sourceRef, userId });
}

/** Demo proposals are grounded in the demo fixtures and only run in demo mode. */
async function demoProposals(userId: string) {
  const email = await db.actionItem.findUnique({ where: { userId_sourceType_sourceId: { userId, sourceType: "email", sourceId: "demo-confirm-saturday" } } });
  if (email?.requiresAction) {
    await proposeOnce(userId, "create_email_draft", {
      to: "team@acme.example",
      subject: "Re: Saturday availability",
      body: "Thanks for your message. I will check my availability and confirm shortly.",
    }, "Acme Academy requested an answer before Friday. Review the wording and your availability before approving this draft.", gmailSource({ id: email.sourceId, subject: email.sourceTitle ?? undefined, from: email.sourceFrom ?? undefined, receivedAt: email.sourceAt?.toISOString() }));
  }
  const document = await db.actionItem.findUnique({ where: { userId_sourceType_sourceId: { userId, sourceType: "document", sourceId: "demo-administrative-document" } } });
  if (document?.requiresAction) {
    await proposeOnce(userId, "create_task", {
      title: "Gather requested administrative documents",
      description: "Review the document request and prepare the requested files.",
      dueAt: document.deadline?.toISOString(), priority: "HIGH",
    }, "The demo document requests documents before September 30.", documentSource({ id: document.sourceId, filename: document.sourceTitle ?? "demo-administrative-document.pdf", createdAt: document.sourceAt ?? new Date() }));
  }
}

function briefRange(days = 7) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  return { start: start.toISOString(), end: end.toISOString() };
}

function demoNarrative(sections: BriefSection[], locale: Locale) {
  const attention = sections.find((section) => section.id === "attention")?.items ?? [];
  const fyi = sections.find((section) => section.id === "fyi")?.items ?? [];
  const h = briefHeadings[locale];
  const copy = locale === "fr"
    ? { none: "- Rien ne vous attend pour le moment.", footer: "Passez en revue les propositions ci-dessous. *Rien ne s'exécute sans votre approbation.*" }
    : { none: "- Nothing is waiting on you right now.", footer: "Review the proposals below. *Nothing runs without your approval.*" };
  const lines = [`### ${h.attention}`];
  if (attention.length) lines.push(...attention.map((item) => `- **${item.title}** — ${item.summary}`));
  else lines.push(copy.none);
  if (fyi.length) lines.push("", `### ${h.fyi}`, ...fyi.map((item) => `- ${item.title} (${item.summary})`));
  lines.push("", copy.footer);
  return lines.join("\n");
}

/**
 * Opens the user's agent thread: the one the caller owns (a chat
 * conversation), else the user's last session, else a fresh thread. The
 * thread id is remembered per user so a brief outside the chat keeps context.
 */
export async function openAgentThread(userId: string, emailIntent: ReturnType<typeof resolveEmailIntent>, preferredThreadId?: string | null, conversationId?: string | null) {
  // A conversation owns its thread: a new conversation starts a fresh one instead of
  // inheriting the user's last session (which would leak context between conversations).
  const fallback = conversationId ? null : (await db.agentSession.findUnique({ where: { userId } }))?.threadId ?? null;
  const previousThreadId = preferredThreadId ?? fallback;
  const opened = await agentRuntime().openThread({ userId, emailIntent, previousThreadId, conversationId });
  await db.agentSession.upsert({ where: { userId }, create: { userId, threadId: opened.threadId }, update: { threadId: opened.threadId } });
  return opened;
}

async function modelBrief(userId: string, prompt: string, context: object, preferredThreadId: string | null | undefined, locale: Locale, conversationId?: string | null) {
  const emailIntent = resolveEmailIntent(prompt);
  const { threadId, model } = await openAgentThread(userId, emailIntent, preferredThreadId, conversationId);
  const h = briefHeadings[locale];
  const instruction = buildPrompt({
    userRequest: prompt,
    externalContent: JSON.stringify(context),
    task: [
      `Write the brief in ${languageName[locale]}.`,
      `Write a concise daily operations brief in Markdown using these headings: ### ${h.attention}, ### ${h.today}, ### ${h.upcoming}, ### ${h.fyi}. Omit empty sections.`,
      "Only mention items present in the external content or returned by IRO read tools; cite the source (sender, subject, or event name) for each item.",
      "You may call IRO read tools for extra context when useful.",
      `Propose writes only when a source explicitly supports them. The user's email intent for this request is "${emailIntent}": ${emailIntent === "send" ? "sending was explicitly requested" : "propose drafts, never send_email"}.`,
      "Explain briefly why each actionable item matters.",
    ].join(" "),
  });
  const result = await agentRuntime().runTurn(threadId, instruction, undefined, { userId, conversationId });
  return { text: result.text, model, threadId };
}

export async function runDailyBrief(userId: string, prompt = "Check what needs my attention today.", onProgress: ProgressReporter = () => {}, options: { threadId?: string | null; locale?: Locale; conversationId?: string | null } = {}) {
  const locale = options.locale ?? DEFAULT_LOCALE;
  onProgress("scanning");
  await scanInbox(userId);
  onProgress("documents");
  await analyzeDocuments(userId);
  onProgress("calendar");
  const items = await db.actionItem.findMany({ where: { userId, ...demoItemFilter() }, orderBy: [{ requiresAction: "desc" }, { deadline: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 30 });
  const tasks = await db.task.findMany({ where: { userId, status: { not: "DONE" } }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 30 });
  const events = await dispatchTool("get_calendar_events", briefRange(), { userId }) as CalendarEvent[];
  const priorProposals = await db.pendingAction.findMany({ where: { userId, ...demoPendingFilter() }, orderBy: { createdAt: "desc" }, take: 50 });
  const sections = buildBriefSections({ items, tasks, events, pending: priorProposals });
  onProgress("thinking");
  let narrative: string;
  let model: string;
  let threadId: string | null = options.threadId ?? null;
  if (isDemoMode()) {
    await demoProposals(userId);
    narrative = demoNarrative(sections, locale);
    model = "Demo fixture engine";
  } else {
    onProgress("writing");
    const result = await modelBrief(userId, prompt, { items, tasks, events }, options.threadId, locale, options.conversationId);
    narrative = result.text;
    model = result.model;
    threadId = result.threadId;
  }
  const pending = await db.pendingAction.findMany({ where: { userId, ...demoPendingFilter() }, orderBy: { createdAt: "desc" }, take: 30 });
  return { narrative, sections, items, tasks, events, pending, model, demo: isDemoMode(), generatedAt: new Date().toISOString(), threadId };
}
