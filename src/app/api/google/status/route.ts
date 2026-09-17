import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export async function GET() {
  const connection = await db.googleConnection.findUnique({ where: { id: "single-user" }, select: { email: true, connectedAt: true } });
  return NextResponse.json({ connected: !!connection, email: connection?.email ?? null, demo: process.env.DAYPILOT_DEMO !== "false", configured: !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && !!process.env.DAYPILOT_ENCRYPTION_KEY });
}
