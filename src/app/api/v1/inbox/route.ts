import { apiRoute, ok } from "@/lib/http/api";
import { listInboxItems } from "@/lib/api/loaders";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
/** Action items detected in Gmail. Only messages that need attention (or notable payments) appear here. */
export const GET = apiRoute(async ({ userId }) => ok(serialize(await listInboxItems(userId))));
