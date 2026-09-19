import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { currentUserId } from "@/lib/auth/user";
import { AppError } from "@/lib/errors/app-error";

export const runtime = "nodejs";
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => {
    const { id } = await params;
    const { status } = z.strictObject({ status: z.enum(["TODO", "IN_PROGRESS", "DONE"]) }).parse(await request.json());
    const userId = await currentUserId();
    const updated = await db.task.updateMany({ where: { id, userId }, data: { status } });
    if (updated.count === 0) throw new AppError("NOT_FOUND", "This task no longer exists");
    return NextResponse.json(await db.task.findUnique({ where: { id } }));
  });
}
