# Codex setup

IRO uses the installed Codex CLI as a local **App Server**. It opens a stdio JSONL session and uses the ChatGPT account signed in to that CLI. No OpenAI API key is required for this path. The [official Codex App Server guide](https://developers.openai.com/codex/app-server/) covers the protocol and ChatGPT browser/device-code login methods.

## Owner steps

1. Install the [Codex CLI](https://developers.openai.com/codex/cli/) or use a Codex desktop installation that exposes the <code>codex</code> executable. Verify with <code>codex --version</code>. If it is not on PATH, set <code>CODEX_BINARY</code> to its absolute path in the environment used to start IRO.
2. Sign in with your own ChatGPT account: run <code>codex login</code> and complete the browser flow. Check with <code>codex login status</code>. Alternatively, open IRO **Settings → ChatGPT / Codex → Connect**; IRO requests an App Server browser login and displays the official sign-in link. **Use device code** is available if the callback is inconvenient. Codex's [authentication guide](https://developers.openai.com/codex/auth/) documents both methods.
3. Refresh Settings. It should show **Connected**, your account, and the active model. IRO calls <code>model/list</code>, selects <code>gpt-5.6-terra</code> when that model is available to the signed-in account, and otherwise lets Codex use its default model. It does not assume account access from the [public Terra model page](https://developers.openai.com/api/docs/models/gpt-5.6-terra).
4. For a live daily brief, also complete [Google setup](GOOGLE_SETUP.md), set <code>DAYPILOT_DEMO=false</code>, and restart the app. Demo mode's brief is deterministic and needs neither connection.

## Runtime behavior

The App Server client handles initialization, account status, model discovery, thread start/resume, user turns, streaming text deltas, completion/failure, and process reconnection. Classification uses the App Server's structured output schema and a second Zod check. The daily brief thread loads the IRO MCP server so Codex can read sources or propose actions. IRO rejects server-initiated approval requests; Google writes still require the application's PendingAction approval workflow.

IRO strips Google credentials, its token-encryption key, <code>DATABASE_URL</code>, and <code>OPENAI_API_KEY</code> from the Codex child process environment. The MCP server is a separate application process with the credentials needed for its Google adapters; Codex sees MCP tool results, not token values.

The development version was validated with <code>codex-cli 0.154.0-alpha.6.2</code>. App Server methods and availability can change across versions; use the [version-matched schema generation](https://developers.openai.com/codex/app-server/) when updating this integration.
