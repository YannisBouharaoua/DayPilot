import { NextRequest, NextResponse } from "next/server";
import { errorPayload, toAppError } from "@/lib/errors/app-error";

const localHosts = ["localhost", "127.0.0.1", "[::1]"];

/**
 * IRO serves one trusted local user. State-changing routes refuse
 * non-loopback hosts and cross-origin callers so a page in another tab
 * cannot approve or create actions on the user's behalf.
 */
export function rejectUnsafeMutation(request: NextRequest) {
  const host = request.nextUrl.hostname;
  if (!localHosts.includes(host)) return NextResponse.json({ error: "Local access only", code: "POLICY" }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin) {
    let parsed: URL;
    try { parsed = new URL(origin); }
    catch { return NextResponse.json({ error: "Cross-origin request blocked", code: "POLICY" }, { status: 403 }); }
    if (!localHosts.includes(parsed.hostname) || parsed.port !== request.nextUrl.port) {
      return NextResponse.json({ error: "Cross-origin request blocked", code: "POLICY" }, { status: 403 });
    }
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Cross-site request blocked", code: "POLICY" }, { status: 403 });
  }
  return null;
}

/** Serializes any error as a safe JSON payload; technical details stay server-side in production. */
export function jsonError(error: unknown) {
  const app = toAppError(error);
  if (app.code === "INTERNAL") console.error("[daypilot]", app.details ?? app.message);
  return NextResponse.json(errorPayload(app), { status: app.status });
}

/** Runs a route body and converts thrown errors into `jsonError` responses. */
export async function handle(fn: () => Promise<NextResponse>) {
  try { return await fn(); }
  catch (error) { return jsonError(error); }
}
