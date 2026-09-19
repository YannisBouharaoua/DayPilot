import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { z } from "zod";
import { apiRoute, ok, parseBody } from "./api";
import { AppError } from "@/lib/errors/app-error";

const local = (init: { method?: string; body?: string } = {}) => new NextRequest("http://127.0.0.1:3000/api/v1/x", { method: init.method ?? "GET", body: init.body, headers: { "sec-fetch-site": "same-origin" } });

describe("API route wrapper", () => {
  it("wraps results in { data } and passes the authenticated user and params", async () => {
    const route = apiRoute<{ id: string }>(async ({ userId, params }) => ok({ userId, id: params.id }));
    const response = await route(local(), { params: Promise.resolve({ id: "42" }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { userId: "local", id: "42" } });
  });

  it("answers 401 with the error envelope and a WWW-Authenticate header when unauthenticated", async () => {
    const route = apiRoute(async () => ok(null));
    const response = await route(new NextRequest("https://daypilot.example/api/v1/x"));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("Bearer");
    expect(await response.json()).toMatchObject({ error: { code: "UNAUTHORIZED", retryable: false } });
  });

  it("maps AppErrors and validation failures to their status codes", async () => {
    const notFound = apiRoute(async () => { throw new AppError("NOT_FOUND", "Gone"); });
    expect((await notFound(local())).status).toBe(404);
    const invalid = apiRoute(async ({ request }) => ok(await parseBody(request, z.strictObject({ status: z.enum(["TODO"]) }))));
    const response = await invalid(local({ method: "POST", body: JSON.stringify({ status: "NOPE" }) }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "VALIDATION" } });
    const malformed = await invalid(local({ method: "POST", body: "{not json" }));
    expect(malformed.status).toBe(400);
  });

  it("treats an empty body as {} so optional-only schemas work", async () => {
    const route = apiRoute(async ({ request }) => ok(await parseBody(request, z.object({ mode: z.string().default("stream") }))));
    expect(await (await route(local({ method: "POST" }))).json()).toEqual({ data: { mode: "stream" } });
  });
});
