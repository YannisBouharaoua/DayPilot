import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { authenticate } from "./api";

const env = { DAYPILOT_API_TOKEN: "secret-token-1234567890" };
const request = (url: string, headers: Record<string, string> = {}) => new NextRequest(url, { headers });

describe("API authentication", () => {
  it("accepts a valid bearer token from anywhere and resolves the acting user", async () => {
    const principal = await authenticate(request("https://daypilot.example/api/v1/status", { authorization: "Bearer secret-token-1234567890" }), env);
    expect(principal).toEqual({ userId: "local", via: "bearer" });
  });

  it("rejects a wrong token, and any token when tokens are not configured", async () => {
    await expect(authenticate(request("https://daypilot.example/api/v1/status", { authorization: "Bearer nope" }), env)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(authenticate(request("http://127.0.0.1:3000/api/v1/status", { authorization: "Bearer secret-token-1234567890" }), {})).rejects.toMatchObject({ code: "UNAUTHORIZED", details: expect.stringContaining("DAYPILOT_API_TOKEN") });
  });

  it("accepts the local web app (same-origin loopback) without a token", async () => {
    const principal = await authenticate(request("http://127.0.0.1:3000/api/v1/chat", { origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin" }), env);
    expect(principal.via).toBe("local-session");
  });

  it("refuses cross-site and non-loopback callers that carry no token", async () => {
    await expect(authenticate(request("http://127.0.0.1:3000/api/v1/chat", { origin: "https://evil.example" }), env)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(authenticate(request("http://127.0.0.1:3000/api/v1/chat", { "sec-fetch-site": "cross-site" }), env)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(authenticate(request("https://daypilot.example/api/v1/chat"), env)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
