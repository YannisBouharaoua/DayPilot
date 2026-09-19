export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "CODEX_UNAVAILABLE"
  | "CODEX_NOT_SIGNED_IN"
  | "GOOGLE_DISCONNECTED"
  | "GOOGLE_NOT_CONFIGURED"
  | "GOOGLE_API"
  | "POLICY"
  | "INTERNAL";

const statusByCode: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  INVALID_STATE: 409,
  CODEX_UNAVAILABLE: 503,
  CODEX_NOT_SIGNED_IN: 409,
  GOOGLE_DISCONNECTED: 409,
  GOOGLE_NOT_CONFIGURED: 409,
  GOOGLE_API: 502,
  POLICY: 403,
  INTERNAL: 500,
};

/**
 * Error with a stable code, a message safe to show in the UI, and optional
 * technical details that are only exposed under "Developer details".
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: string;
  readonly retryable: boolean;

  constructor(code: ErrorCode, message: string, options: { details?: string; retryable?: boolean; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.details = options.details;
    this.retryable = options.retryable ?? (code === "CODEX_UNAVAILABLE" || code === "GOOGLE_API" || code === "INTERNAL");
  }

  get status() { return statusByCode[this.code]; }
}

export type ErrorPayload = { error: string; code: ErrorCode; retryable: boolean; details?: string };

function describeUnknown(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return typeof error === "string" ? error : "Unknown error";
}

/**
 * Translates any thrown value into a user-facing payload. Technical strings
 * (spawn errors, stack fragments, upstream messages) are moved to `details`.
 */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const raw = describeUnknown(error);
  const lower = raw.toLowerCase();
  if (lower.includes("enoent") && lower.includes("codex")) {
    return new AppError("CODEX_UNAVAILABLE", "Codex is unavailable", { details: raw, cause: error });
  }
  if (lower.includes("codex app server") || lower.includes("codex") && (lower.includes("timed out") || lower.includes("exited") || lower.includes("disconnected"))) {
    return new AppError("CODEX_UNAVAILABLE", "Codex is unavailable", { details: raw, cause: error });
  }
  if (lower.includes("google is not connected")) {
    return new AppError("GOOGLE_DISCONNECTED", "Google is not connected", { details: raw, cause: error });
  }
  if (lower.includes("oauth client id and secret are missing") || lower.includes("daypilot_encryption_key")) {
    return new AppError("GOOGLE_NOT_CONFIGURED", "Google is not configured", { details: raw, cause: error });
  }
  if (lower.includes("invalid_grant") || lower.includes("gaxios") || lower.includes("googleapis")) {
    return new AppError("GOOGLE_API", "Google could not complete this request", { details: raw, cause: error });
  }
  if (error instanceof Error && error.name === "ZodError") {
    return new AppError("VALIDATION", "Some fields are invalid", { details: raw, cause: error });
  }
  return new AppError("INTERNAL", "Something went wrong", { details: raw, cause: error });
}

export function errorPayload(error: unknown, includeDetails = process.env.NODE_ENV !== "production"): ErrorPayload {
  const app = toAppError(error);
  return { error: app.message, code: app.code, retryable: app.retryable, ...(includeDetails && app.details ? { details: app.details } : {}) };
}
