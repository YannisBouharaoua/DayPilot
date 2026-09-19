import { apiRoute, ok } from "@/lib/http/api";
import { cancelChatGptLogin } from "@/lib/codex/chatgpt-api";

export const runtime = "nodejs";
export const POST = apiRoute(async ({ userId }) => { await cancelChatGptLogin(userId); return ok({ cancelled: true }); });
