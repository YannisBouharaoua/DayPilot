import { apiRoute, ok } from "@/lib/http/api";
import { disconnectChatGPT } from "@/lib/codex/chatgpt-api";

export const runtime = "nodejs";
/** Revokes this user's ChatGPT connection: stops their assistant process and deletes its stored credentials. */
export const POST = apiRoute(async ({ userId }) => ok(await disconnectChatGPT(userId)));
