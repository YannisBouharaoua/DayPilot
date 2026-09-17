import { NextRequest, NextResponse } from "next/server";

export function rejectUnsafeMutation(request: NextRequest) {
  const localHosts = ["localhost", "127.0.0.1", "[::1]"];
  const host = request.nextUrl.hostname;
  if (!localHosts.includes(host)) return NextResponse.json({ error: "Local access only" }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin) {
    let parsed: URL;
    try { parsed = new URL(origin); }
    catch { return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 }); }
    if (!localHosts.includes(parsed.hostname) || parsed.port !== request.nextUrl.port) {
      return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 });
    }
  }
  return null;
}
