import { apiRoute, ok } from "@/lib/http/api";
import { scanInbox } from "@/lib/analysis/brief";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
/** Reads recent Gmail messages and classifies the new ones. Read-only towards Google. */
export const POST = apiRoute(async ({ userId }) => ok(serialize(await scanInbox(userId))));
