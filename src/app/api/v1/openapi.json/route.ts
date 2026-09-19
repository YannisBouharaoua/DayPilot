import { NextRequest, NextResponse } from "next/server";
import { openApiDocument } from "@/lib/api/openapi";

export const runtime = "nodejs";
/** The API contract. Public: it describes shapes, never data. */
export function GET(request: NextRequest) {
  return NextResponse.json(openApiDocument(request.nextUrl.origin), { headers: { "Cache-Control": "public, max-age=300" } });
}
