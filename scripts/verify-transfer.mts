/**
 * Compares the SQLite source with the PostgreSQL target row by row after
 * `transfer-sqlite-to-postgres.mts`: every id, every DateTime (to the ms),
 * every enum/boolean/JSON string. Secrets are compared by SHA-256 only.
 *
 *   npx tsx scripts/verify-transfer.mts [--source dev.db]
 */
import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createPrismaClient } from "../src/lib/db";

const option = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
const sqlite = new Database(resolve(process.cwd(), option("--source") ?? "dev.db"), { readonly: true, fileMustExist: true });
const pg = createPrismaClient({ max: 2 });
const hash = (v: unknown) => createHash("sha256").update(String(v)).digest("hex").slice(0, 12);
const parseDate = (v: unknown) => v == null ? null : new Date(/^\d{4}-\d{2}-\d{2}T/.test(String(v)) ? String(v) : String(v).replace(" ", "T") + "Z").getTime();
const normalize = (row: Record<string, unknown>, dates: string[], booleans: string[], secrets: string[]) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (dates.includes(k)) out[k] = v instanceof Date ? v.getTime() : parseDate(v);
    else if (booleans.includes(k)) out[k] = v === 1 || v === true;
    else if (secrets.includes(k)) out[k] = hash(v);
    else out[k] = v;
  }
  return out;
};
const specs = [
  { name: "User", model: "user", dates: ["createdAt"] },
  { name: "GoogleConnection", model: "googleConnection", dates: ["connectedAt"], secrets: ["encryptedRefreshToken"] },
  { name: "ChatGptConnection", model: "chatGptConnection", dates: ["connectedAt", "updatedAt"] },
  { name: "AgentSession", model: "agentSession", dates: ["updatedAt"] },
  { name: "Device", model: "device", dates: ["createdAt", "updatedAt"], secrets: ["token"] },
  { name: "Task", model: "task", dates: ["dueAt", "createdAt", "updatedAt"] },
  { name: "ActionItem", model: "actionItem", dates: ["deadline", "sourceAt", "createdAt"], booleans: ["requiresAction"] },
  { name: "PendingAction", model: "pendingAction", dates: ["createdAt", "decidedAt", "executedAt", "completedAt"] },
  { name: "Document", model: "document", dates: ["createdAt"] },
  { name: "ProcessedSource", model: "processedSource", dates: ["processedAt"] },
  { name: "Conversation", model: "conversation", dates: ["createdAt", "updatedAt"] },
  { name: "ChatMessage", model: "chatMessage", dates: ["createdAt"] },
] as { name: string; model: string; dates: string[]; booleans?: string[]; secrets?: string[] }[];

let problems = 0; const summary: Record<string, string> = {};
for (const spec of specs) {
  const key = spec.name === "ChatGptConnection" ? "userId" : "id";
  const src = sqlite.prepare(`SELECT * FROM "${spec.name}"`).all() as Record<string, unknown>[];
  const dst = await (pg as unknown as Record<string, { findMany(): Promise<Record<string, unknown>[]> }>)[spec.model].findMany();
  const byKey = new Map(dst.map((r) => [String(r[key]), normalize(r, spec.dates, spec.booleans ?? [], spec.secrets ?? [])]));
  let identical = 0; const diffs: string[] = [];
  for (const raw of src) {
    const a = normalize(raw, spec.dates, spec.booleans ?? [], spec.secrets ?? []); const b = byKey.get(String(raw[key]));
    if (!b) { diffs.push(`missing ${spec.name} ${key}=${hash(raw[key])}`); continue; }
    const bad = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    if (bad.length) diffs.push(`${spec.name} ${hash(raw[key])}: ${bad.join(",")}`); else identical++;
  }
  problems += diffs.length + (dst.length !== src.length ? 1 : 0);
  summary[spec.name] = `${identical}/${src.length} identical, target ${dst.length}${diffs.length ? ` — ${diffs.slice(0, 3).join("; ")}` : ""}`;
}
console.table(summary);
// Focused checks the migration plan called out.
const conv = await pg.conversation.findMany({ select: { threadId: true }, where: { threadId: { not: null } } });
const srcThreads = sqlite.prepare(`SELECT threadId FROM Conversation WHERE threadId IS NOT NULL`).all() as { threadId: string }[];
const sameThreads = srcThreads.every((r) => conv.some((c) => c.threadId === r.threadId));
const lastPg = await pg.chatMessage.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { id: true, role: true, kind: true, createdAt: true, content: true } });
const lastSq = sqlite.prepare(`SELECT id, role, kind, createdAt, content FROM ChatMessage ORDER BY createdAt DESC LIMIT 5`).all() as Record<string, unknown>[];
const sameLast = lastPg.every((m, i) => m.id === lastSq[i].id && m.role === lastSq[i].role && m.kind === lastSq[i].kind && hash(m.content) === hash(lastSq[i].content) && m.createdAt.getTime() === parseDate(lastSq[i].createdAt));
const statusPg = Object.fromEntries((await pg.pendingAction.groupBy({ by: ["status"], _count: true })).map((g) => [g.status, g._count]));
const statusSq = Object.fromEntries((sqlite.prepare(`SELECT status, count(*) n FROM PendingAction GROUP BY status`).all() as { status: string; n: number }[]).map((r) => [r.status, r.n]));
console.log(JSON.stringify({ conversationThreadIds: { source: srcThreads.length, target: conv.length, allPresent: sameThreads }, last5ChatMessages: sameLast ? "identical" : "DIFFERENT", pendingActionStatuses: { source: statusSq, target: statusPg }, userCreatedAt: (await pg.user.findUnique({ where: { id: "local" } }))?.createdAt.toISOString() }, null, 1));
await pg.$disconnect(); sqlite.close();
console.log(problems ? `PROBLEMS: ${problems}` : "VERIFIED: source and target are identical");
process.exit(problems ? 1 : 0);
