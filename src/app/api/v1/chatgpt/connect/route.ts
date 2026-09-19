import { apiRoute, ok } from "@/lib/http/api";
import { startChatGptLogin } from "@/lib/codex/chatgpt-api";

export const runtime = "nodejs";
/** Starts the device-code login for this user: returns the URL and code to enter, and when they expire. */
export const POST = apiRoute(async ({ userId }) => ok(await startChatGptLogin(userId), { status: 202 }));
