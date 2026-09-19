import { describe, expect, it } from "vitest";
import { AppError, errorPayload, toAppError } from "./app-error";

describe("user-facing errors", () => {
  it("hides technical Codex failures behind a friendly message", () => {
    const error = toAppError(new Error("spawn codex ENOENT"));
    expect(error.code).toBe("CODEX_UNAVAILABLE");
    expect(error.message).toBe("Codex is unavailable");
    expect(error.details).toContain("ENOENT");
    expect(error.retryable).toBe(true);
    expect(toAppError(new Error("Codex App Server exited (1): boom")).code).toBe("CODEX_UNAVAILABLE");
    expect(toAppError(new Error("Codex turn timed out")).code).toBe("CODEX_UNAVAILABLE");
  });

  it("maps Google connectivity problems", () => {
    expect(toAppError(new Error("Google is not connected")).code).toBe("GOOGLE_DISCONNECTED");
    expect(toAppError(new AppError("GOOGLE_NOT_CONFIGURED", "Google is not configured")).status).toBe(409);
  });

  it("keeps details out of production payloads", () => {
    const payload = errorPayload(new Error("TypeError: Failed to fetch"), false);
    expect(payload).toEqual({ error: "Something went wrong", code: "INTERNAL", retryable: true });
    expect(errorPayload(new Error("TypeError: Failed to fetch"), true).details).toContain("Failed to fetch");
  });

  it("passes AppError through unchanged", () => {
    const original = new AppError("INVALID_STATE", "Only actions awaiting approval can be approved");
    expect(toAppError(original)).toBe(original);
    expect(original.status).toBe(409);
    expect(original.retryable).toBe(false);
  });
});
