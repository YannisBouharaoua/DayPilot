import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { codex } from "@/lib/codex/client";
import { runtimeId } from "@/lib/agent/runtime";
import { startChatGptLogin } from "@/lib/codex/chatgpt-api";
import { currentUserId } from "@/lib/auth/user";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";

export const runtime = "nodejs";
/** Legacy entry point. Per-user runtime: device code for this user. Legacy runtime: browser or device login on the machine's Codex. */
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => {
    const { mode } = z.strictObject({ mode: z.enum(["browser", "device"]).default("browser") }).parse(await request.json());
    const userId = await currentUserId();
    if (runtimeId() === "codex-user" || mode === "device") return NextResponse.json(await startChatGptLogin(userId));
    return NextResponse.json(await codex.startLogin());
  });
}
