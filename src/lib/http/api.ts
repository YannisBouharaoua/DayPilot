import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import { errorPayload, toAppError, type ErrorPayload } from "@/lib/errors/app-error";
import { authenticate, type ApiPrincipal } from "@/lib/auth/api";

/**
 * Conventions of the public API (`/api/v1`):
 *
 *   success  → 2xx `{ "data": … }`            (lists add `"nextCursor"`)
 *   failure  → 4xx/5xx `{ "error": { code, message, retryable, details? } }`
 *   streams  → `application/x-ndjson`, one JSON event per line
 *
 * Every route is wrapped in `apiRoute`, which authenticates first, then turns
 * thrown AppErrors (and Zod errors) into the failure envelope.
 */
export type ApiError = { error: Omit<ErrorPayload, "error"> & { message: string } };

export function ok<T>(data: T, init: ResponseInit & { nextCursor?: string | null } = {}) {
  const { nextCursor, ...rest } = init;
  return NextResponse.json(nextCursor === undefined ? { data } : { data, nextCursor }, rest);
}

export function fail(error: unknown) {
  const app = toAppError(error);
  if (app.code === "INTERNAL") console.error("[daypilot/api]", app.details ?? app.message);
  const payload = errorPayload(app);
  const body: ApiError = { error: { message: payload.error, code: payload.code, retryable: payload.retryable, ...(payload.details ? { details: payload.details } : {}) } };
  return NextResponse.json(body, { status: app.status, headers: app.code === "UNAUTHORIZED" ? { "WWW-Authenticate": 'Bearer realm="daypilot"' } : undefined });
}

export type RouteContext<P extends Record<string, string> = Record<string, never>> = { request: NextRequest; principal: ApiPrincipal; userId: string; params: P };
type Handler<P extends Record<string, string>> = (context: RouteContext<P>) => Promise<Response>;

/** Authenticated route: resolves the caller, awaits dynamic params, converts errors. */
export function apiRoute<P extends Record<string, string> = Record<string, never>>(handler: Handler<P>) {
  return async (request: NextRequest, context?: { params?: Promise<P> | P }): Promise<Response> => {
    try {
      const principal = await authenticate(request);
      const params = (await context?.params) ?? ({} as P);
      return await handler({ request, principal, userId: principal.userId, params });
    } catch (error) { return fail(error); }
  };
}

/** Parses a JSON body against a schema; an empty body counts as `{}` so optional-only schemas work. */
export async function parseBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
  const text = await request.text();
  let json: unknown = {};
  if (text.trim()) {
    try { json = JSON.parse(text); }
    catch { throw toAppError(Object.assign(new Error("Body must be valid JSON"), { name: "ZodError" })); }
  }
  return schema.parse(json);
}

export function parseQuery<T>(request: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
}

/** NDJSON stream from an async producer; `emit` writes one event per line and the stream closes when the producer settles. */
export function ndjson(producer: (emit: (event: object) => void) => Promise<void>, status = 200) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try { await producer(emit); }
      catch (error) { emit({ type: "error", error: errorPayload(error) }); }
      finally { controller.close(); }
    },
  });
  return new Response(stream, { status, headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
