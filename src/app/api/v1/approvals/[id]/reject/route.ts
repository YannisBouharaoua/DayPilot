import { apiRoute, ok } from "@/lib/http/api";
import { actions } from "@/lib/actions/service";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
export const POST = apiRoute<{ id: string }>(async ({ userId, params }) => ok(serialize(await actions.reject(params.id, { userId }))));
