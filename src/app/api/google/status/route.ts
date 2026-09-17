import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export async function GET() {
  const connection = await db.googleConnection.findUnique({ where: { id: "single-user" }, select: { email: true, connectedAt: true } });
  return NextResponse.json({ connected: !!connection, email: connection?.email ?? null, demo: process.env.DAYPILOT_DEMO !== "false" });
}
