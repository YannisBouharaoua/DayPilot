import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { db } from "@/lib/db";
import { encryptToken, oauthClient } from "@/lib/google/oauth";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const redirect = (status: string) => NextResponse.redirect(new URL(`/settings?google=${status}`, request.url));
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const cookie = request.cookies.get("daypilot_google_oauth_state")?.value ?? "";
  const validState = !!state && !!cookie && state.length === cookie.length && timingSafeEqual(Buffer.from(state), Buffer.from(cookie));
  if (!validState) return redirect("invalid-state");
  const code = request.nextUrl.searchParams.get("code");
  if (!code || request.nextUrl.searchParams.has("error")) return redirect("denied");
  try {
    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    const existing = await db.googleConnection.findUnique({ where: { id: "single-user" } });
    if (!tokens.refresh_token && !existing) throw new Error("Google did not return an offline refresh token");
    client.setCredentials(tokens);
    const gmail = google.gmail({ version: "v1", auth: client });
    const profile = await gmail.users.getProfile({ userId: "me" });
    await db.googleConnection.upsert({
      where: { id: "single-user" },
      create: { encryptedRefreshToken: encryptToken(tokens.refresh_token!), scope: tokens.scope ?? "", email: profile.data.emailAddress },
      update: { ...(tokens.refresh_token ? { encryptedRefreshToken: encryptToken(tokens.refresh_token) } : {}), scope: tokens.scope ?? existing?.scope ?? "", email: profile.data.emailAddress },
    });
    const response = redirect("connected");
    response.cookies.delete("daypilot_google_oauth_state");
    return response;
  } catch {
    return redirect("failed");
  }
}
