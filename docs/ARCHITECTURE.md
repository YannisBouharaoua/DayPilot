# Architecture

IRO is a local, single-user Next.js application. Server routes orchestrate source processing, local storage, Codex, and Google adapters. UI components never receive OAuth tokens.

## Request flow

1. **Observe:** <code>runDailyBrief</code> scans recent Gmail (or the three demo emails), skips previously processed messages, and analyzes stored PDFs. Every analysis is checked against a strict Zod schema before persistence.
2. **Prioritize:** ActionItems record the source reference (sender, subject, time, link), priority, deadline, proposed next step, and explanation. `buildBriefSections` groups real records into Needs attention / Today / Upcoming / FYI deterministically; the model never adds items. The demo narrative is deterministic; live mode asks Codex for a Markdown brief. `/api/brief` streams progress phases as NDJSON.
3. **Propose:** Codex can call nine IRO MCP tools. Read tools return data. All three write tools validate arguments and create a PendingAction only. Demo mode also creates two source-grounded example proposals.
4. **Approve:** The Approvals screen renders one card per action with its type, fields, source, risk level and an explicit CTA. The user can edit a PENDING_APPROVAL proposal, reject it, or approve it. Approval atomically claims the action and runs one validated executor.
5. **Execute:** A local task is inserted into the database. In live mode, the Google adapter can create a Gmail draft, send an email, or create/update/delete a Calendar event only after the stored action is in EXECUTING state.

## Boundaries

| Boundary | Responsibility |
| --- | --- |
| <code>src/components</code> | Presentation and user interactions. |
| <code>src/app/api</code> | Local HTTP entry points, input validation, and calls to domain services. |
| <code>src/lib/analysis</code> | Structured source classification, deduplication, daily brief. |
| <code>src/lib/codex</code> | App Server JSONL client, model discovery, thread lifecycle, streaming events, MCP configuration. |
| <code>src/lib/mcp</code> and <code>src/lib/tools</code> | Typed and validated IRO tool surface. Codex starts one MCP process per user from the bundle `dist/mcp/server.mjs` (`scripts/build-mcp.mjs`, esbuild, project code only; node_modules stay external). Rebuild with `npm run build:mcp` (or `build:mcp:watch`) after editing tool code; `npm run dev`/`build` do it. Measured 2026-09-19: ≈130 MB RSS per MCP after a tool call (was ≈205 MB with tsx + the whole `googleapis` index; `src/lib/google/sdk.ts` loads only Gmail and Calendar). |
| <code>src/lib/actions</code> | PendingAction state machine, action catalog (labels, CTAs, risk), atomic execution claim. |
| <code>src/lib/agent</code> | Prompt layering (system / user / external) and email intent resolution. |
| <code>src/lib/status</code> | Real connectivity probes for Codex, Google, Gmail and Calendar. |
| <code>src/lib/errors</code> | Typed errors with user-facing messages and developer details. |
| <code>src/lib/google</code> | OAuth, read adapters, and approval-gated writes. |
| <code>src/lib/documents</code> | PDF validation and local text extraction. |
| <code>prisma</code> | PostgreSQL schema, migrations (baseline <code>20260919143000_init_postgres</code>; SQLite history archived in <code>migrations-sqlite/</code>), seed. |

## Codex integration

The backend launches the installed Codex CLI with <code>codex app-server --stdio</code>, performs <code>initialize</code>, reads account and model status, and starts or resumes threads. Live classification uses a JSON output schema and Zod validation. The brief thread has the IRO MCP server configured. The client consumes streaming item deltas and turn completion events; it rejects server-initiated approval requests and reconnects after process exit. It prefers <code>gpt-5.6-terra</code> only when returned by <code>model/list</code>.

The App Server supports ChatGPT account login; IRO does not ask for an OpenAI API key. See the [official App Server documentation](https://developers.openai.com/codex/app-server/), [authentication guide](https://developers.openai.com/codex/auth/), and [MCP guide](https://developers.openai.com/codex/mcp/).

## Identity and the agent runtime

Every table carries a `userId` and every query, proposal and Google call is scoped by it. The local build has one `User` row, `local`; `src/lib/auth/user.ts` resolves the acting user (from `DAYPILOT_USER_ID` for the MCP subprocess, else `local`) and is the single place a hosted build replaces with a session lookup. Decisions (`approve`, `reject`, `edit`) take a `{ userId }` scope and report someone else's action as missing.

The model sits behind `AgentRuntime` (`src/lib/agent/runtime.ts`): `openThread`, `runTurn` with tool/delta events, and `structured` for classification. `runtimes/codex.ts` implements it with the local Codex CLI; `DAYPILOT_AGENT` selects the runtime. Policy (approval-first, draft-first, untrusted external content) lives in the prompts and the tool registry, not in the runtime, so swapping it for an API-based agent loop cannot weaken it.

## ChatGPT per user (codex-user runtime)

`AGENT_RUNTIME=codex-user` (the default in development since the Phase 2.5 dogfood) gives every IRO user their own Codex App Server. `CodexAccountManager` (`src/lib/codex/account-manager.ts`) is the single owner of the relation user ↔ `CODEX_HOME` ↔ process: homes live under `IRO_CODEX_ROOT/<HMAC-SHA256(IRO_CODEX_PATH_SECRET, userId)[:32]>/` with mode 0700 and a `config.toml` written by IRO (`src/lib/codex/home.ts`; keys checked against Codex 0.155.0: sandbox read-only, web search off, plugins/apps/browser/computer/image/hooks/goals/shell features off). Processes start on demand, are reused while active, evicted after `CODEX_IDLE_TTL_MS` idle (never during a turn), capped by `CODEX_MAX_PROCESSES`, and stopped on shutdown; homes persist. Login is the ChatGPT device-code flow (the account must allow device codes for Codex); `account/read` + `account/rateLimits/read` at startup and the `account/updated` / `account/rateLimits/updated` notifications keep the non-secret state in `ChatGptConnection`. Credentials stay in `auth.json` inside the home; IRO never reads it. `disconnectChatGPT` refuses new turns, waits for or interrupts running ones, stops the process, deletes the home and forgets the Codex threads (`Conversation.threadId`, `AgentSession`). Turns on one conversation are serialized (`src/lib/agent/locks.ts`); different conversations run in parallel. Current implementation assumes a single IRO backend instance (in-memory pool and locks). `AGENT_RUNTIME=codex-legacy` (the default outside development) keeps the original single machine-wide Codex.

## Public API

Clients (the web app, the iOS app, scripts) talk to `/api/v1` — see [API.md](API.md). Every route goes through `apiRoute` (`src/lib/http/api.ts`): `authenticate` turns the request into a `userId` (bearer token or the local web session), then the handler runs against loaders and services that are already user-scoped. Responses use one envelope (`{ data }` / `{ error }`), long turns can run asynchronously after a `202`, and the contract is published as OpenAPI from the same Zod schemas the routes validate with (`src/lib/api/`).

## Persistence and idempotency

<code>ActionItem</code> and <code>ProcessedSource</code> each have a unique source type/source ID pair. The analysis service marks processed sources and avoids duplicate ActionItems. <code>PendingAction</code> stores proposal arguments, explanation, status, result/error, and execution time. Status changes use conditional database updates, so concurrent approval requests cannot both claim one action.

Current migrations create Task, ActionItem, PendingAction, Document, ProcessedSource, GoogleConnection, and AgentSession. Google refresh tokens are encrypted before they reach the database with a key from the ignored local environment file.

The application database is PostgreSQL (Neon for the hosted build) through Prisma 7 with `@prisma/adapter-pg` (`src/lib/db.ts`): every process opens its own small pool on the pooled `DATABASE_URL` (web app, future worker, one MCP server per user — the MCP reads its environment file itself; the URL is never part of the configuration handed to Codex, and Codex's own environment is stripped of `DATABASE_URL`, `DIRECT_URL`, `SHADOW_DATABASE_URL`, `TEST_DATABASE_URL`, `PG*`, `NEON_*`). Prisma Migrate uses the direct `DIRECT_URL` (`prisma.config.ts`). Sorting on nullable dates is explicit (`nulls: "last"`: dated items first). Codex's per-user homes and their internal SQLite files are not part of this database and are never migrated. Per-user Codex state stays on the worker's disk; the application data is the only shared state, which is what lets the web/API tier and the Codex worker run on separate machines.

## Operational boundaries

IRO has no queue, background scheduler, hosted authentication, or distributed worker. The application must be running to process a brief. A failure after a remote Google API accepts a write but before IRO records EXECUTED can leave a FAILED local status even though the remote object exists; review Gmail/Calendar before retrying. The UI does not offer an automatic retry of failed writes.
