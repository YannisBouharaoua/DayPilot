import { NextResponse } from "next/server";
import { codex } from "@/lib/codex/client";

export const runtime = "nodejs";
export async function GET() {
  try {
    const [account, models] = await Promise.all([codex.account(), codex.models()]);
    const active = models.find((item) => item.model === "gpt-5.6-terra" && !item.hidden) ?? models.find((item) => item.isDefault);
    return NextResponse.json({ connected: account.account?.type === "chatgpt", account: account.account?.email ?? null, model: active?.displayName ?? "Codex default", modelId: active?.model ?? null });
  } catch (error) {
    return NextResponse.json({ connected: false, model: null, error: error instanceof Error ? error.message : "Codex unavailable" });
  }
}
