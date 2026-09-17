import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  try {
    const { id } = await params;
    const { status } = z.strictObject({ status: z.enum(["TODO", "IN_PROGRESS", "DONE"]) }).parse(await request.json());
    return NextResponse.json(await db.task.update({ where: { id }, data: { status } }));
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Task update failed" }, { status: 400 }); }
}
