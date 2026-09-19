/**
 * One-off transfer of IRO's application data from the local SQLite file to
 * PostgreSQL. Reads SQLite directly (better-sqlite3, no Prisma client for the
 * old provider), writes through the PostgreSQL Prisma client, keeps every id,
 * threadId, timestamp, enum and JSON string verbatim.
 *
 *   npx tsx scripts/transfer-sqlite-to-postgres.mts                 # dry run: counts only
 *   npx tsx scripts/transfer-sqlite-to-postgres.mts --apply          # writes into an EMPTY target
 *   npx tsx scripts/transfer-sqlite-to-postgres.mts --apply --merge  # allows a non-empty target (skips existing ids)
 *
 * Source: --source <path> (default: ./dev.db). Target: DATABASE_URL (or --target <url>).
 * Nothing is ever logged that could contain a secret: no URLs, no token columns, no row bodies.
 */
import Database from "better-sqlite3";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createPrismaClient } from "../src/lib/db";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const apply = flag("--apply"); const merge = flag("--merge");
const sourcePath = resolve(process.cwd(), option("--source") ?? "dev.db");
if (!existsSync(sourcePath)) { console.error(`source not found: ${sourcePath}`); process.exit(1); }

/** Tables in foreign-key order, with the columns that need a type conversion. */
const tables: { name: string; model: string; dates: string[]; booleans?: string[] }[] = [
  { name: "User", model: "user", dates: ["createdAt"] },
  { name: "GoogleConnection", model: "googleConnection", dates: ["connectedAt"] },
  { name: "ChatGptConnection", model: "chatGptConnection", dates: ["connectedAt", "updatedAt"] },
  { name: "AgentSession", model: "agentSession", dates: ["updatedAt"] },
  { name: "Device", model: "device", dates: ["createdAt", "updatedAt"] },
  { name: "Task", model: "task", dates: ["dueAt", "createdAt", "updatedAt"] },
  { name: "ActionItem", model: "actionItem", dates: ["deadline", "sourceAt", "createdAt"], booleans: ["requiresAction"] },
  { name: "PendingAction", model: "pendingAction", dates: ["createdAt", "decidedAt", "executedAt", "completedAt"] },
  { name: "Document", model: "document", dates: ["createdAt"] },
  { name: "ProcessedSource", model: "processedSource", dates: ["processedAt"] },
  { name: "Conversation", model: "conversation", dates: ["createdAt", "updatedAt"] },
  { name: "ChatMessage", model: "chatMessage", dates: ["createdAt"] },
];

/**
 * SQLite stores Prisma DateTime as ISO text ("2026-09-19T10:20:24.459+00:00");
 * rows written by raw SQL (`CURRENT_TIMESTAMP` in a migration) look like
 * "2026-09-18 22:11:34" and are UTC as well. Both are parsed as UTC.
 */
export function parseSqliteDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return new Date(value);
  const text = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2}T/.test(text) ? text : text.replace(" ", "T") + "Z";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new Error(`unparseable date: ${JSON.stringify(text)}`);
  return date;
}

function convert(row: Record<string, unknown>, spec: (typeof tables)[number]) {
  const out: Record<string, unknown> = { ...row };
  for (const column of spec.dates) if (column in out) out[column] = parseSqliteDate(out[column]);
  for (const column of spec.booleans ?? []) if (column in out) out[column] = out[column] === 1 || out[column] === true;
  return out;
}

async function main() {
  const sqlite = new Database(sourcePath, { readonly: true, fileMustExist: true });
  const pg = createPrismaClient({ url: option("--target"), max: 2 });
  const models = pg as unknown as Record<string, { count(): Promise<number>; createMany(args: { data: unknown[]; skipDuplicates: boolean }): Promise<{ count: number }> }>;
  const report: { table: string; source: number; targetBefore: number; inserted: number; targetAfter: number }[] = [];
  try {
    const targetTotal = (await Promise.all(tables.map((t) => models[t.model].count()))).reduce((a, b) => a + b, 0);
    if (apply && targetTotal > 0 && !merge) { console.error(`target already holds ${targetTotal} rows; pass --merge to add missing rows`); process.exit(2); }
    console.log(`${apply ? "APPLY" : "DRY RUN"}${merge ? " (merge)" : ""} — source: ${sourcePath.replace(process.cwd(), ".")} → target: PostgreSQL (${targetTotal} rows before)`);
    for (const spec of tables) {
      const rows = sqlite.prepare(`SELECT * FROM "${spec.name}"`).all() as Record<string, unknown>[];
      const before = await models[spec.model].count();
      let inserted = 0;
      if (apply && rows.length) {
        const data = rows.map((row) => convert(row, spec));
        for (let i = 0; i < data.length; i += 200) inserted += (await models[spec.model].createMany({ data: data.slice(i, i + 200), skipDuplicates: true })).count;
      }
      const after = await models[spec.model].count();
      report.push({ table: spec.name, source: rows.length, targetBefore: before, inserted, targetAfter: after });
    }
  } finally { sqlite.close(); await pg.$disconnect(); }
  console.table(report);
  const mismatched = report.filter((r) => apply ? r.targetAfter < r.source : false);
  if (apply) console.log(mismatched.length ? `MISMATCH: ${mismatched.map((r) => r.table).join(", ")}` : "OK: every table has at least as many rows as the source");
}
main().catch((error) => { console.error(String(error).replace(/postgres(ql)?:\/\/\S+/g, "postgresql://<redacted>")); process.exit(1); });
