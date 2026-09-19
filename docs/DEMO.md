# Demo walkthrough

The demo is fictional and works without Google or Codex credentials. On startup, its calendar fixtures use the current local day; on first processing, the email request uses the next Friday and the document request uses the next September 30.

## Start

    npm install
    cp .env.example .env.local
    npm run db:migrate
    npm run db:seed
    npm run dev

Leave <code>DAYPILOT_DEMO=true</code> and visit [the local app](http://127.0.0.1:3000). A **Demo data** badge is shown in the top bar whenever demo mode is on; with demo mode off, fixture emails, documents and proposals are hidden. The home page is the chat: click **Run my daily brief** (or type it). In demo mode, other questions get grounded replies built from the fixtures.

## What to inspect

1. **Chat and Today:** The brief appears as a chat reply with the proposals it created right below it, approvable inline; the **Today** page keeps the last brief and groups items by urgency. A reply request and an administrative document request need attention. Each has a priority, deadline, and reason. The invoice is informational; the promotion is ignored. Today's Dentist and Gym events provide calendar context.
2. **Inbox:** The Saturday availability email requests a reply before Friday. The €82 invoice will be charged automatically and does not become a task. The promotion does not appear as an ActionItem.
3. **Approvals:** A prepared Gmail draft and a local task proposal are awaiting approval. Expand a row to see the exact fields and why it was proposed. Edit, reject, or approve one. Approval of the task creates a real Task in SQLite; approval of the Gmail draft is explicitly simulated while demo mode is on.
4. **Tasks:** Open the task created through approval and change its status.
5. **Documents:** Download the fictional PDF from the page, then drag it onto the upload area. The real local PDF parser extracts its text and creates an ActionItem with a September 30 deadline. A duplicate upload is a distinct stored document; the pre-seeded demo source remains unchanged.
6. **Settings:** ChatGPT/Codex status reflects your installed CLI login if present. Google remains disconnected until you supply your own OAuth credentials. Demo mode continues to use fictional data regardless of connection status.

## Live mode

Follow [Codex setup](CODEX_SETUP.md) and [Google setup](GOOGLE_SETUP.md), set <code>DAYPILOT_DEMO=false</code>, then restart. Live mode reads your connected Gmail and Calendar and asks Codex to classify sources and write the daily brief. Every draft or calendar event still requires explicit approval. The project cannot verify a real Google write without the owner's Google credentials and consent.
