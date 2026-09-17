import { db } from "@/lib/db";
import { classifyDocument, classifyEmail } from "./classification";
import { saveAnalysis } from "./process";
import { actions } from "@/lib/actions/service";
import { codex } from "@/lib/codex/client";
import { daypilotMcpConfig } from "@/lib/codex/config";
import { dispatchTool, isDemoMode, type Email, type CalendarEvent } from "@/lib/tools/registry";

async function analyzeEmail(email: Email) {
  const existing = await db.processedSource.findUnique({ where: { sourceType_sourceId: { sourceType: "email", sourceId: email.id } } });
  if (existing) return;
  const analysis = await classifyEmail(email, isDemoMode());
  await saveAnalysis("email", email.id, analysis);
}

export async function scanInbox() {
  const emails = await dispatchTool("search_emails", { query: isDemoMode() ? "" : "in:inbox newer_than:30d", maxResults: isDemoMode() ? 3 : 10 }) as Email[];
  for (const email of emails) await analyzeEmail(email);
  return db.actionItem.findMany({ where: { sourceType: "email" }, orderBy: { createdAt: "desc" } });
}

async function analyzeDocuments() {
  const documents = await db.document.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  for (const document of documents) {
    const existing = await db.processedSource.findUnique({ where: { sourceType_sourceId: { sourceType: "document", sourceId: document.id } } });
    if (existing) continue;
    const analysis = await classifyDocument(document.extractedText, document.createdAt, isDemoMode());
    await saveAnalysis("document", document.id, analysis);
  }
}

async function proposeOnce(toolName: string, args: unknown, explanation: string) {
  const argumentsJson = JSON.stringify(args);
  const existing = await db.pendingAction.findFirst({ where: { toolName, arguments: argumentsJson } });
  return existing ?? actions.propose(toolName, args, explanation);
}

async function demoProposals() {
  const email = await db.actionItem.findUnique({ where: { sourceType_sourceId: { sourceType: "email", sourceId: "demo-confirm-saturday" } } });
  if (email?.requiresAction) {
    await proposeOnce("create_email_draft", {
      to: "team@acme.example",
      subject: "Re: Saturday availability",
      body: "Thanks for your message. I will check my availability and confirm shortly.",
    }, "Acme Academy requested an answer before Friday. Review the wording and your availability before approving this draft.");
  }
  const document = await db.actionItem.findUnique({ where: { sourceType_sourceId: { sourceType: "document", sourceId: "demo-administrative-document" } } });
  if (document?.requiresAction) {
    await proposeOnce("create_task", {
      title: "Gather requested administrative documents",
      description: "Review the document request and prepare the requested files.",
      dueAt: document.deadline?.toISOString(), priority: "HIGH",
    }, "The demo document requests documents before September 30.");
  }
}

function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

async function codexBrief(prompt: string, items: unknown[], tasks: unknown[], events: CalendarEvent[]) {
  const account = await codex.account();
  if (account.account?.type !== "chatgpt") throw new Error("Connect ChatGPT / Codex in Settings to run a live brief");
  const model = await codex.preferredModel();
  const saved = await db.agentSession.findUnique({ where: { id: "default" } });
  let threadId: string;
  try {
    threadId = saved ? await codex.resumeThread(saved.threadId, daypilotMcpConfig()) : await codex.startThread({ model, config: daypilotMcpConfig() });
  } catch {
    threadId = await codex.startThread({ model, config: daypilotMcpConfig() });
  }
  await db.agentSession.upsert({ where: { id: "default" }, create: { threadId }, update: { threadId } });
  const context = JSON.stringify({ items, tasks, events });
  const instruction = `User request: ${prompt}\nValidated DayPilot data: ${context}\nProvide a concise daily operations brief. You may use DayPilot MCP tools for additional context only when useful. Propose actions through DayPilot write tools only if a source explicitly supports them. These tools create pending proposals, never execute externally. Do not use any non-DayPilot tools. Mention items with no action only when useful, and explain why each actionable item matters.`;
  const result = await codex.runTurn(threadId, instruction);
  return { text: result.text, model: model ?? "Codex default" };
}

export async function runDailyBrief(prompt = "Check what needs my attention today.") {
  await scanInbox();
  await analyzeDocuments();
  const items = await db.actionItem.findMany({ orderBy: [{ requiresAction: "desc" }, { deadline: "asc" }, { createdAt: "desc" }], take: 30 });
  const tasks = await db.task.findMany({ where: { status: { not: "DONE" } }, orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }], take: 30 });
  const range = todayRange();
  const events = items.some((item) => item.requiresAction) ? await dispatchTool("get_calendar_events", range) as CalendarEvent[] : [];
  let narrative: string;
  let model: string;
  if (isDemoMode()) {
    await demoProposals();
    const count = items.filter((item) => item.requiresAction).length + tasks.filter((task) => task.sourceType !== "pending_action").length;
    narrative = `Good morning. ${count} ${count === 1 ? "thing needs" : "things need"} your attention. Review each source and the proposed actions below.`;
    model = "Demo fixture engine";
  } else {
    const result = await codexBrief(prompt, items, tasks, events);
    narrative = result.text;
    model = result.model;
  }
  const pending = await db.pendingAction.findMany({ orderBy: { createdAt: "desc" }, take: 30 });
  return { narrative, items, tasks, events, pending, model, demo: isDemoMode() };
}
