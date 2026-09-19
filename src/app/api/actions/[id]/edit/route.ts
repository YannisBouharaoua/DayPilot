import { NextRequest, NextResponse } from "next/server";
import { actions } from "@/lib/actions/service";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => NextResponse.json(await actions.edit((await params).id, await request.json(), { userId: await currentUserId() })));
}
