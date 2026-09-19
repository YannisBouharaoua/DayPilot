import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

dotenv.config({ path: ".env.local" });

/**
 * IRO's application database (PostgreSQL). Every process that needs it —
 * the web app, the future worker, one MCP server per user — opens its own
 * small pool on the *pooled* `DATABASE_URL`; `DIRECT_URL` is reserved for
 * Prisma Migrate (see prisma.config.ts). Codex never receives either URL.
 */
export type DatabaseOptions = {
  /** Connection string; defaults to `DATABASE_URL`. */
  url?: string;
  /** Pool size for this process; defaults to `DATABASE_POOL_MAX` or 5. */
  max?: number;
  /** Idle connections are released after this delay (ms); defaults to 30 s. */
  idleTimeoutMillis?: number;
};

export function databaseUrl(env: Record<string, string | undefined> = process.env) {
  const url = env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (PostgreSQL connection string, pooled endpoint)");
  if (url.startsWith("file:")) throw new Error("DATABASE_URL still points at SQLite; IRO uses PostgreSQL (see docs/notes/2026-09-19-postgres-migration.md)");
  return url;
}

export function createPrismaClient(options: DatabaseOptions = {}): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: options.url ?? databaseUrl(),
    max: options.max ?? Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30_000,
  });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaModels?: string };

// The dev singleton is keyed by a fingerprint of the generated schema (every
// model's scalar fields), so `prisma generate` after a schema change yields a
// fresh client on the next hot reload instead of a stale one missing new
// models or columns. (Model accessors are proxied, so the prototype is useless here.)
// The previous client is disconnected so its pool does not linger across reloads.
const models = Object.keys(Prisma.ModelName).sort().map((name) => {
  const fields = (Prisma as unknown as Record<string, Record<string, string> | undefined>)[`${name}ScalarFieldEnum`];
  return `${name}(${Object.keys(fields ?? {}).join("|")})`;
}).join(",");

function currentClient(): PrismaClient {
  if (globalForPrisma.prisma && globalForPrisma.prismaModels === models) return globalForPrisma.prisma;
  if (globalForPrisma.prisma) void globalForPrisma.prisma.$disconnect().catch(() => undefined);
  const client = createPrismaClient();
  globalForPrisma.prisma = client; globalForPrisma.prismaModels = models;
  return client;
}

/**
 * The shared client. Created on first use, not at import time, so modules that
 * import `db` can be loaded (and unit-tested with a mock) without a database.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = currentClient();
    const value = Reflect.get(client, property) as unknown;
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(client) : value;
  },
});
