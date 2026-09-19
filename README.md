# IRO

**An agentic personal operations assistant that turns emails, documents and deadlines into concrete actions.**

IRO is a local-first, single-user application. Ask **“Check what needs my attention.”** It checks useful sources, explains what matters, and prepares actions for your review. The agent can propose a Gmail draft, an email send, a calendar change, or a task; every write waits for your approval, and each approval button says exactly what will happen (**Create draft**, **Approve & send**, **Create event**).

> **Demo GIF / video placeholder:** add a short recording of the Daily Brief, PDF upload, and approval flow here.

## Why

An inbox, calendar, and folder of PDFs each hold a fragment of your work. IRO connects explicit requests and deadlines to a small list of grounded next steps. An automatic invoice and a promotion do not become tasks merely because they arrived in Gmail.

## Try the demo

Requirements: Node.js 22+, npm, a PostgreSQL database (a local server for development, a Neon branch for the hosted build) and a local Codex CLI for live AI mode. Demo mode runs without Google credentials.

    npm install
    cp .env.example .env.local   # set DATABASE_URL (pooled) and DIRECT_URL (direct)
    npm run db:migrate
    npm run db:seed
    npm run dev

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Keep <code>DAYPILOT_DEMO=true</code>, click **Run Daily Brief**, then visit **Approvals** to edit, reject, or approve a proposal. The default request is “Check what needs my attention today.” The Settings page shows the Codex account and discovered active model when the local CLI is signed in. The demo brief itself uses deterministic fixtures so it works without sign-in.

The demo has a reply request, an automatically charged €82 invoice, a promotion, an administrative document due September 30, and today's Dentist and Gym events. The promotion is ignored, the invoice is informational, and the reply/document request become actionable. Download the [demo PDF](output/pdf/demo-administrative-document.pdf) from **Documents** and upload it to exercise the same parser used for your PDFs. See [the demo walkthrough](docs/DEMO.md).

## Features

| Area | V0.1 behavior |
| --- | --- |
| Inbox | Scan recent Gmail, classify explicit requests with validated structured output, and avoid duplicate items. |
| Documents | Drag and drop a text-based PDF up to 10 MB; extract text locally and create a source-backed ActionItem when appropriate. |
| Daily brief | Combine ActionItems, tasks, and calendar context when useful; show priority, deadline, source, and reason. |
| Approvals | Each proposal is a card with its exact fields, source, risk level, and an explicit CTA. Edit, reject, or approve. High-impact actions (send email, delete event) ask for a second confirmation. |
| Draft vs send | `create_email_draft` and `send_email` are distinct actions. "Prepare", "write" or "reply" always produce a draft; sending needs an explicit request, and an ambiguous request is downgraded to a draft. |
| Connections | ChatGPT/Codex through the local App Server; Google through a user-owned OAuth client. |
| Demo | Fictional sources and simulated Google writes; local task approval creates a real task in the database. |

## Agent loop and architecture

~~~mermaid
flowchart TD
    UI[Next.js UI] --> API[IRO backend]
    API --> DB[(PostgreSQL / Prisma)]
    API --> Codex[Codex App Server]
    Codex --> MCP[IRO MCP server]
    MCP --> Read[Read tools: Gmail, Calendar, Tasks, Documents]
    MCP --> Propose[Write tool proposals]
    Read --> Google[Google APIs via backend adapters]
    Propose --> Pending[(PendingAction)]
    API --> Pending
    Pending --> Approval[Human review: edit, reject, approve]
    Approval --> Engine[Approval state machine]
    Engine --> Local[Create local task]
    Engine --> GoogleWrite[Create Gmail draft or Calendar event]
~~~

**READ → automatic. THINK → automatic. PROPOSE → automatic. WRITE → human approval required.** Google writes are available only to the approval engine after an atomic state transition (`PROPOSED → PENDING_APPROVAL → APPROVED → EXECUTING → COMPLETED | FAILED`, or `PENDING_APPROVAL → REJECTED`). Sending email is implemented but only reachable through an approved `send_email` action. The Codex process receives no Google OAuth token or encryption key, and Gmail/Calendar/PDF content is passed to the model as fenced, untrusted data. See [architecture](docs/ARCHITECTURE.md) and [security](docs/SECURITY.md).

## Live connections

1. Install and sign in to the [Codex CLI](docs/CODEX_SETUP.md), or use **Settings → ChatGPT / Codex → Connect**. IRO uses the officially supported App Server and the user's ChatGPT/Codex login when available. No <code>OPENAI_API_KEY</code> is required. It discovers available models and chooses GPT-5.6 Terra if offered by that account; otherwise it uses the Codex default.
2. Follow [Google OAuth setup](docs/GOOGLE_SETUP.md) to create a Google Cloud project, enable Gmail and Calendar, configure the consent screen and a Web application OAuth client, and add its credentials to <code>.env.local</code>.
3. Set <code>DAYPILOT_DEMO=false</code>, restart IRO, and click **Connect Google** in Settings. The real Google path cannot be exercised without your own consent and credentials.

The local development URL and OAuth redirect URI must use the same host, <code>127.0.0.1</code>. Keep the app on your own computer.

## Language

The interface is in French by default; switch to English from the top bar or Settings. The choice is saved per user (`User.locale`) and drives dates, the model's replies and the brief.

## ChatGPT per user

<code>AGENT_RUNTIME=codex-user</code> (the default in <code>next dev</code>) gives each IRO user an isolated Codex (their own ChatGPT login, threads and quota). Settings → ChatGPT walks through the device-code login; the account must have “device code authorization for Codex” enabled in ChatGPT's security settings. Related variables: <code>IRO_CODEX_ROOT</code> (defaults to <code>.iro/codex-homes</code> in development only), <code>IRO_CODEX_PATH_SECRET</code>, <code>IRO_CODEX_MODEL</code>, <code>CODEX_IDLE_TTL_MS</code> (600000), <code>CODEX_MAX_PROCESSES</code> (8). <code>AGENT_RUNTIME=codex-legacy</code> (the default outside development) keeps using this machine's own Codex.

## API

Everything the web app does goes through the versioned API at <code>/api/v1</code>, documented in [docs/API.md](docs/API.md) and as OpenAPI at <code>/api/v1/openapi.json</code>. Set <code>DAYPILOT_API_TOKEN</code> in <code>.env.local</code> to let other clients (an iOS app, scripts) call it with a bearer token.

## Development

    npm run lint
    npm run typecheck
    npm test
    npm run build

Prisma migration files live in <code>prisma/migrations</code> (PostgreSQL baseline; the pre-2026-09-19 SQLite history is archived in <code>prisma/migrations-sqlite</code>); run <code>npm run db:migrate</code> after pulling a new migration, <code>npm run db:deploy</code> on a shared branch. <code>DATABASE_URL</code> is the pooled runtime endpoint, <code>DIRECT_URL</code> the direct endpoint Prisma Migrate needs; see <code>docs/notes/2026-09-19-postgres-migration.md</code>. Tests: <code>npm test</code> (unit, no database), <code>npm run test:db</code> (local PostgreSQL, database name must contain <code>test</code>), <code>npm run test:neon</code> (dedicated Neon branch, manual). Uploaded PDFs are in the ignored <code>uploads/</code> directory. The tracked <code>output/pdf/demo-administrative-document.pdf</code> is a fictional sample. Environment values belong in ignored <code>.env.local</code>.

**Stack:** Next.js 16 App Router, React 19, strict TypeScript, Prisma 7, PostgreSQL (Neon), Zod, Google APIs, Codex App Server, MCP, pdf-parse, Vitest, ESLint. No Docker service is required.

## Screenshots

> **Screenshot placeholders:** dashboard after a brief; document upload and analysis; editable PendingAction; Settings connections.

## Roadmap

- Better source refresh and incremental sync.
- More helpful time suggestions and calendar conflict handling.
- Accessibility and UI polish after real-user feedback.
- Packaging the local app for simpler installation.

## V0.1 limits

This is a local single-user project, with no background scheduler or multi-user authentication. The demo uses a deterministic classifier; live email and document classification require a connected Codex account. PDFs need embedded text; OCR and scanned images are unsupported. Google OAuth with real credentials has not been end-to-end tested in this repository. Google restricted Gmail scopes may require verification for broader distribution. Keep the local server private; it is not a hardened public deployment.

## License

[MIT](LICENSE).
