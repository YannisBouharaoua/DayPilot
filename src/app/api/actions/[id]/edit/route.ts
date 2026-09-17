import { NextRequest, NextResponse } from "next/server";
import { actions } from "@/lib/actions/service";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  try { const { id } = await params; return NextResponse.json(await actions.edit(id, await request.json())); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Edit failed" }, { status: 400 }); }
}
