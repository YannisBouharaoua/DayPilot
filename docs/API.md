# IRO API v1

Base URL: `http://127.0.0.1:3000/api/v1` (local build). The contract is served as OpenAPI 3.1 at `GET /api/v1/openapi.json` — generate clients from it (e.g. `openapi-generator` for Swift) instead of hand-writing request types.

## Authentication

| Client | Credential | Resolves to |
|---|---|---|
| Apps and scripts (iOS, curl) | `Authorization: Bearer <DAYPILOT_API_TOKEN>` | the local owner |
| The web app on the same origin | its local session (loopback, same-origin) | the local owner |

Set `DAYPILOT_API_TOKEN` in `.env.local` (any long random string) to enable bearer access. Without it, bearer requests are refused. A hosted build swaps both rows for real sessions in one place, `src/lib/auth/api.ts`; routes never see anything but a `userId`.

Unauthenticated requests get `401` with `WWW-Authenticate: Bearer`.

## Conventions

- Success: `2xx` with `{ "data": … }`. Lists add `"nextCursor"` (`null` when exhausted); pass it back as `?cursor=`.
- Failure: `4xx`/`5xx` with `{ "error": { "code", "message", "retryable", "details"? } }`. `code` is stable (`VALIDATION`, `UNAUTHORIZED`, `NOT_FOUND`, `INVALID_STATE`, `CODEX_UNAVAILABLE`, `CODEX_NOT_SIGNED_IN`, `GOOGLE_DISCONNECTED`, `GOOGLE_NOT_CONFIGURED`, `GOOGLE_API`, `POLICY`, `INTERNAL`); `details` only appears outside production.
- Streams: `application/x-ndjson`, one JSON event per line.
- A resource owned by another user is reported as `NOT_FOUND`, never as forbidden.
- Dates are ISO-8601 strings.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/status` | Model runtime + Google connectivity (`?fresh=1` bypasses the 60 s cache) |
| GET | `/overview` | Sections by urgency, KPIs, awaiting proposals, last brief |
| GET | `/chat` | Current conversation + messages (`inFlight` when a turn is pending) |
| POST | `/chat/conversations` | Start a new conversation |
| POST | `/chat/messages` | Send a message — `mode: "stream"` (NDJSON) or `"async"` (202 + poll) |
| GET | `/approvals` | Proposals; `?status=awaiting|inflight|history|all&limit&cursor` |
| POST | `/approvals` | Create a proposal in the user's name (still needs approval) |
| GET | `/approvals/{id}` | One proposal |
| PATCH | `/approvals/{id}` | Edit the arguments of a proposal awaiting approval |
| POST | `/approvals/{id}/approve` | Approve **and execute** — the only path to a Google write |
| POST | `/approvals/{id}/reject` | Reject |
| GET | `/tasks` · PATCH `/tasks/{id}` | Tasks and status changes |
| GET | `/inbox` · POST `/inbox/scan` | Detected email items; scan Gmail (read-only) |
| GET | `/documents` · POST `/documents` | Stored PDFs; upload + analyze (multipart `file`) |
| GET/PUT | `/devices` · DELETE `/devices/{token}` | Push token registration (APNs/FCM) |
| GET | `/chatgpt/status` | This user's ChatGPT connection (state, account, plan, usage — never a token) |
| POST | `/chatgpt/connect` · `/chatgpt/cancel` · `/chatgpt/disconnect` | Device-code login, cancel, full revocation |

## The chat from a mobile client

A turn can take up to a minute. Two options:

1. **Streaming** — `POST /chat/messages` with `{ "message": "…" }` and read the NDJSON events as they arrive: `user`, `activity` (tool in use), `delta` (text), `proposal`, then `done` or `error`. `URLSession` delivers bytes progressively; this is the best experience when the app is in the foreground.
2. **Async** — `POST /chat/messages` with `{ "message": "…", "mode": "async" }` returns `202` immediately with the stored user message and a `pending` assistant message. Poll `GET /chat` (its `activity` fills in as tools run) until that message's `kind` is `message`, `brief` or `error`. Nothing is lost if the app is backgrounded.

Asking for a daily brief ("Run my daily brief", `/brief`) runs the full scan → classify → brief pipeline and stores the result as a `brief` message.

## Approving from a client

Proposals carry `toolName`, JSON `arguments`, `explanation` and a `sourceRef`. Show the exact arguments to the user; for `send_email` and `delete_calendar_event` ask for a second confirmation in the app, because `POST /approvals/{id}/approve` executes immediately and returns the action with `status` `COMPLETED` (see `result`) or `FAILED` (see `error`). Nothing is ever retried automatically.

To send a draft as an email from a client: `POST /approvals` with `toolName: "send_email"` and the draft's arguments, then approve the new proposal, then reject the draft. This mirrors the web app's "Send email" button.

## Example

```bash
TOKEN=$(grep DAYPILOT_API_TOKEN .env.local | cut -d'"' -f2)
curl -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:3000/api/v1/approvals?status=awaiting"
curl -H "Authorization: Bearer $TOKEN" -X POST -H "Content-Type: application/json" \
  -d '{"message":"What needs a reply this week?","mode":"async"}' http://127.0.0.1:3000/api/v1/chat/messages
```

## Legacy routes

The pre-v1 routes under `/api/*` (e.g. `/api/actions/:id/approve`, `/api/chat`, `/api/brief`) still work for the transition but are not part of the contract; new clients should use `/api/v1` only. Codex sign-in (`/api/codex/*`) and Google OAuth (`/api/google/*`) are browser flows and stay outside v1.
