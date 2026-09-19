import { apiRoute, ok } from "@/lib/http/api";
import { chatGptStatus } from "@/lib/codex/chatgpt-api";

export const runtime = "nodejs";
/** This user's ChatGPT connection: state, account email, plan, usage. Never a token. */
export const GET = apiRoute(async ({ userId }) => ok(await chatGptStatus(userId)));
