import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors/app-error";
import { currentUserId } from "./user";

/**
 * Who is calling the API. Two credentials are accepted:
 *
 *   1. `Authorization: Bearer <token>` — for apps (iOS, scripts). The token is
 *      compared in constant time to DAYPILOT_API_TOKEN and resolves to the
 *      local owner. A hosted build validates a session token here instead.
 *   2. The local browser session — a same-origin request from the loopback
 *      host, which is how the web app calls its own API today. A hosted build
 *      reads the auth cookie here instead.
 *
 * Anything else is 401. This is the only function that turns a request into a
 * userId; every route goes through it.
 */
export type ApiPrincipal = { userId: string; via: "bearer" | "local-session" };

const localHosts = ["localhost", "127.0.0.1", "[::1]"];
export const API_TOKEN_ENV = "DAYPILOT_API_TOKEN";

function bearerToken(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

function sameString(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** True when the request comes from the web app served by this same local server (no cross-site caller). */
export function isLocalSession(request: NextRequest) {
  if (!localHosts.includes(request.nextUrl.hostname)) return false;
  const origin = request.headers.get("origin");
  if (origin) {
    let parsed: URL;
    try { parsed = new URL(origin); } catch { return false; }
    if (!localHosts.includes(parsed.hostname) || parsed.port !== request.nextUrl.port) return false;
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  return true;
}

export async function authenticate(request: NextRequest, env: Record<string, string | undefined> = process.env): Promise<ApiPrincipal> {
  const token = bearerToken(request);
  if (token !== null) {
    const expected = env[API_TOKEN_ENV];
    if (!expected) throw new AppError("UNAUTHORIZED", "API tokens are not enabled", { details: `Set ${API_TOKEN_ENV} in .env.local to allow bearer access`, retryable: false });
    if (!sameString(token, expected)) throw new AppError("UNAUTHORIZED", "Invalid API token", { retryable: false });
    return { userId: await currentUserId(env), via: "bearer" };
  }
  if (isLocalSession(request)) return { userId: await currentUserId(env), via: "local-session" };
  throw new AppError("UNAUTHORIZED", "Sign in or send a bearer token", { retryable: false });
}
