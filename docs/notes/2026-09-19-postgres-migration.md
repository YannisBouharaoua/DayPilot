# Phase 3A — SQLite → PostgreSQL (Neon)

**What changed (2026-09-19).** The IRO application database moved from a local SQLite file to PostgreSQL:
`prisma/schema.prisma` → `provider = "postgresql"`, runtime through `@prisma/adapter-pg` (`src/lib/db.ts`,
`createPrismaClient()` + lazy shared `db`), Prisma Migrate through `DIRECT_URL` (`prisma.config.ts`), new
migration history (`prisma/migrations/20260919143000_init_postgres`), the SQLite history archived in
`prisma/migrations-sqlite/`. Codex homes (`.iro/codex-homes/*`, incl. Codex's own `*.sqlite` files) are
untouched and out of scope.

**Environment.**

| Variable | Use |
|---|---|
| `DATABASE_URL` | pooled endpoint (Neon `-pooler`, `sslmode=require`) — runtime for the web app, the worker and each MCP process |
| `DIRECT_URL` | direct endpoint — `prisma migrate dev/deploy`, `prisma migrate status` |
| `SHADOW_DATABASE_URL` | only if `migrate dev` cannot create its shadow database |
| `DATABASE_POOL_MAX` | pool size per process (default 5; the MCP uses 2) |
| `TEST_DATABASE_URL` | local PostgreSQL for `npm run test:db` (database name must contain `test`; it is truncated) |
| `NEON_TEST_DATABASE_URL` / `NEON_TEST_DIRECT_URL` | dedicated Neon test branch for `npm run test:neon` |

All of them are stripped from the environment handed to Codex (`src/lib/codex/client.ts`). The MCP server
reads `.env.local` (or the worker's environment) itself; the database URL is never part of the MCP
configuration passed through Codex.

**Behaviour decisions.** `orderBy` on nullable dates is explicit: `{ sort: "asc", nulls: "last" }` on
`Task.dueAt` and `ActionItem.deadline` (dated items first — intentionally different from the old SQLite
order, where undated rows came first). JSON kept in `String` columns (`PendingAction.arguments/sourceRef/result`,
`ChatMessage.meta`, `ChatGptConnection.lastRateLimits`) is unchanged.

**Data transfer.** `scripts/transfer-sqlite-to-postgres.mts` (dry run by default, `--apply` explicit,
refuses a non-empty target without `--merge`, keeps every id/threadId/timestamp/enum/JSON string) and
`scripts/verify-transfer.mts` (row-by-row comparison; secrets compared by hash only). SQLite `DateTime`
values are ISO text with `+00:00`, except rows written by raw SQL (`CURRENT_TIMESTAMP` → `YYYY-MM-DD HH:MM:SS`,
UTC) — both are parsed as UTC.

**Rollback (kept for a few days).** `git tag pre-postgres`, `dev.db.pre-postgres`, `.env.local.pre-postgres`.
To roll back: `git checkout pre-postgres -- prisma src/lib/db.ts prisma.config.ts package.json package-lock.json`,
restore `.env.local`, `npm install && npx prisma generate`, restart. Rows written to PostgreSQL after the
transfer are not carried back.

**Tests.** `npm test` = unit, no database (the shared `db` is created on first use, so modules importing it
load without one). `npm run test:db` = `tests/db/**` on local PostgreSQL (`prisma migrate deploy` in global
setup, `TRUNCATE` between tests). `npm run test:neon` = the same suite plus `tests/neon/**` on a dedicated
Neon branch, manual/nightly.

**Operations on Neon.** Never run `prisma migrate` against the pooled URL. Expect a cold start (hundreds of
ms to a few seconds) on the first query after the compute autosuspends; the MCP does not query at startup,
so its 20 s startup timeout is unaffected. Each MCP process holds at most 2 connections and releases idle
ones after 30 s.
