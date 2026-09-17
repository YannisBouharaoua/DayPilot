import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { GOOGLE_SCOPES, oauthClient } from "@/lib/google/oauth";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    const state = randomBytes(32).toString("base64url");
    const url = oauthClient().generateAuthUrl({ access_type: "offline", prompt: "consent", scope: [...GOOGLE_SCOPES], state });
    const response = NextResponse.redirect(url);
    response.cookies.set("daypilot_google_oauth_state", state, { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", maxAge: 600, path: "/" });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Google setup failed" }, { status: 400 });
  }
}
