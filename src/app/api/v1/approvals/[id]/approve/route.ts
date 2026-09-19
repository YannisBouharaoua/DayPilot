import { apiRoute, ok } from "@/lib/http/api";
import { actions } from "@/lib/actions/service";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
/** Approves and executes one action awaiting approval. The only way a write reaches Google. */
export const POST = apiRoute<{ id: string }>(async ({ userId, params }) => ok(serialize(await actions.approve(params.id, { userId }))));
