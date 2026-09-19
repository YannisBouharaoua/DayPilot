import { NextResponse } from "next/server";
import { chatGptStatus } from "@/lib/codex/chatgpt-api";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
export async function GET() {
  const status = await chatGptStatus(await currentUserId());
  return NextResponse.json({ ...status, connected: status.state === "connected" });
}
