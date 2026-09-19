import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { gmail as gmailApi } from "@/lib/google/sdk";
import { db } from "@/lib/db";
import { encryptToken, oauthClient } from "@/lib/google/oauth";
import { invalidateGoogleStatus } from "@/lib/status/connections";
import { currentUserId } from "@/lib/auth/user";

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
    const userId = await currentUserId();
    const existing = await db.googleConnection.findUnique({ where: { userId } });
    // Google only returns a refresh token on the first consent (or with prompt=consent).
    const encryptedRefreshToken = tokens.refresh_token ? encryptToken(tokens.refresh_token) : existing?.encryptedRefreshToken;
    if (!encryptedRefreshToken) throw new Error("Google did not return an offline refresh token");
    client.setCredentials(tokens);
    const gmail = gmailApi({ version: "v1", auth: client });
    const profile = await gmail.users.getProfile({ userId: "me" });
    await db.googleConnection.upsert({
      where: { userId },
      create: { userId, encryptedRefreshToken, scope: tokens.scope ?? "", email: profile.data.emailAddress },
      update: { encryptedRefreshToken, scope: tokens.scope ?? existing?.scope ?? "", email: profile.data.emailAddress },
    });
    invalidateGoogleStatus(userId);
    const response = redirect("connected");
    response.cookies.delete("daypilot_google_oauth_state");
    return response;
  } catch (error) {
    console.error("[daypilot] Google OAuth callback failed:", error instanceof Error ? error.message : error);
    return redirect("failed");
  }
}
