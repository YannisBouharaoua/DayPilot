import { apiRoute, ok } from "@/lib/http/api";
import { loadOverview } from "@/lib/api/loaders";

export const runtime = "nodejs";
/** The "Today" read model: sections by urgency, KPIs, awaiting proposals and the last brief. */
export const GET = apiRoute(async ({ userId }) => ok(await loadOverview(userId)));
