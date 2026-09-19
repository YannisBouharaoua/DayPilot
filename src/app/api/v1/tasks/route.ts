import { apiRoute, ok } from "@/lib/http/api";
import { listTasks } from "@/lib/api/loaders";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
export const GET = apiRoute(async ({ userId }) => ok(serialize(await listTasks(userId))));
