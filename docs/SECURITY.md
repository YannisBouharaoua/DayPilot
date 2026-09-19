# Security model

IRO V0.1 runs for one trusted local user on loopback. Do not expose its HTTP server to a LAN or the public internet. It has no multi-user login layer.

## Human approval

| Phase | Policy |
| --- | --- |
| READ | Automatic after the owner connects sources. |
| THINK | Automatic; live results are checked against a strict structured schema. |
| PROPOSE | Automatic; write tool calls persist a PendingAction rather than calling Google. |
| WRITE | Requires an explicit UI approval. |

The state machine is explicit (`src/lib/actions/engine.ts`):

    PROPOSED → PENDING_APPROVAL → APPROVED → EXECUTING → COMPLETED
    PENDING_APPROVAL → REJECTED
    EXECUTING → FAILED

Each action stores its type, validated payload, explanation, who requested it (agent or user), a source reference, and the `createdAt`, `decidedAt`, `executedAt` and `completedAt` timestamps plus result or error. Editing is limited to PENDING_APPROVAL. Conditional SQLite updates claim actions atomically, preventing two concurrent approvals from executing the same action. The Google writer checks that the stored action is EXECUTING and validates its arguments again. Failed writes are not retried automatically. `src/lib/actions/engine.test.ts` proves the invariant **a write never executes without an approved pending action**.

### Draft versus send

`create_email_draft` (risk: low) and `send_email` (risk: high) are separate tools. The user's request is classified by `resolveEmailIntent` (`src/lib/agent/intent.ts`): only an explicit verb such as "send" / "envoie" yields a send intent; "prepare", "write", "reply" or any ambiguous mix yields a draft. The intent is passed to the MCP subprocess, and a `send_email` call outside a send intent is downgraded to a draft proposal. Even with a send intent, the email is only sent after the user clicks **Approve & send** and confirms. Calendar changes (`create`, `update`, `delete_calendar_event`) follow the same path.

## Data and credentials

- Google Client ID, Client secret, encryption key, database credentials and uploaded PDFs stay in the ignored <code>.env.local</code> / on the owner's machine; <code>uploads/</code> and local database files are ignored by Git. Application data lives in PostgreSQL (Neon), reachable only with the credentials in the environment.
- The OAuth callback checks a random, short-lived state value in an HTTP-only, SameSite=Lax cookie. Refresh tokens are encrypted with AES-256-GCM before they are stored in the database; the encryption key is kept separately in <code>.env.local</code>.
- Google OAuth tokens never appear in client component props or JSON API responses. The Codex child process is launched without Google environment variables, the encryption key, <code>DATABASE_URL</code>/<code>DIRECT_URL</code> (and other database variables), or <code>OPENAI_API_KEY</code>. The MCP server loads its database credentials from its own environment file, never from the configuration passed through Codex. IRO's MCP tool results contain source data and proposed actions, not OAuth tokens.
- State-changing HTTP routes reject non-loopback hostnames, cross-origin `Origin` headers and cross-site `Sec-Fetch-Site` values. The development server binds to <code>127.0.0.1</code>.
- API errors are normalized (`src/lib/errors/app-error.ts`): the UI receives a stable code and a plain message; technical details are only attached outside production and shown under "Developer details".
- PDF upload checks the declared MIME type, extension, 10 MB limit, and PDF signature; the filename is normalized before local storage. Text extraction is limited to 100,000 characters. No OCR, remote PDF service, or vector store is used.

## Limits and residual risk

Email, calendar and PDF text is untrusted input. Prompts are assembled by `buildPrompt` (`src/lib/agent/prompt.ts`) with three separated layers — SYSTEM INSTRUCTIONS, USER REQUEST, EXTERNAL CONTENT — and the external layer is fenced with sentinels that the content itself cannot close or reopen. The backend validates model outputs against strict schemas and enforces write approval regardless of what the model says. A model can still misclassify content; review reasons and proposal arguments before approval. Codex is a local process owned by the same OS user, with read-only tool sandboxing and instructions to use only IRO tools. V0.1 does not claim to isolate that process from every file the OS user can read; owners should use a dedicated local environment when processing sensitive mail. The MCP subprocess itself needs Google credentials to call the Google APIs.

Google's <code>gmail.compose</code> scope allows both drafts and sending; IRO uses it for both, always behind an approved PendingAction. <code>calendar.events</code> also grants event edits. Restricting the app's code paths and the human approval gate is therefore essential; scope choice alone cannot enforce those rules. Google categorizes the Gmail scopes as restricted, which matters for public distribution. See [Google setup](GOOGLE_SETUP.md) and the [official Gmail scope descriptions](https://developers.google.com/workspace/gmail/api/auth/scopes).

This project does not provide a remote deployment hardening guide, OAuth verification package, audit logging service, or independent security assessment. Treat the local database and encryption key as sensitive backups.
