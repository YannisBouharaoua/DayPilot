import { apiRoute, ok, parseQuery } from "@/lib/http/api";
import { statusQuery } from "@/lib/api/schemas";
import { connectivityStatus } from "@/lib/status/connections";

export const runtime = "nodejs";
/** Connectivity of the model runtime and Google, plus runtime flags. Never includes tokens or secrets. */
export const GET = apiRoute(async ({ request, userId }) => {
  const { fresh } = parseQuery(request, statusQuery);
  return ok(await connectivityStatus(userId, { fresh: fresh === "1" }));
});
