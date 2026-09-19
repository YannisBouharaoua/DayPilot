import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decryptToken, oauthClient } from "@/lib/google/oauth";
import { invalidateGoogleStatus } from "@/lib/status/connections";
import { handle, rejectUnsafeMutation } from "@/lib/http/local";
import { currentUserId } from "@/lib/auth/user";

export const runtime = "nodejs";
/** Revokes the refresh token at Google (best effort) and removes it locally. */
export async function POST(request: NextRequest) {
  const blocked = rejectUnsafeMutation(request);
  if (blocked) return blocked;
  return handle(async () => {
    const userId = await currentUserId();
    const connection = await db.googleConnection.findUnique({ where: { userId } });
    if (connection) {
      try { await oauthClient().revokeToken(decryptToken(connection.encryptedRefreshToken)); }
      catch { /* Revocation is best effort; the local copy is removed regardless. */ }
      await db.googleConnection.delete({ where: { userId } });
    }
    invalidateGoogleStatus(userId);
    return NextResponse.json({ disconnected: true });
  });
}
