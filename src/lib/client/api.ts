import type { ErrorCode, ErrorPayload } from "@/lib/errors/app-error";

/** Failure body of the v1 API: `{ error: { code, message, retryable, details? } }`. */
type ApiErrorEnvelope = { error: { code?: ErrorCode; message?: string; retryable?: boolean; details?: string } };
type AnyErrorPayload = Partial<ErrorPayload> & { error?: string } | ApiErrorEnvelope;

/** Error surfaced to components: a friendly message plus optional developer details. Accepts both the legacy flat payload and the v1 envelope. */
export class ClientError extends Error {
  code: ErrorCode;
  details?: string;
  retryable: boolean;
  constructor(payload: AnyErrorPayload) {
    const flat = payload && typeof payload.error === "object" && payload.error !== null
      ? { error: payload.error.message, code: payload.error.code, retryable: payload.error.retryable, details: payload.error.details }
      : (payload as Partial<ErrorPayload> & { error?: string });
    super(flat.error ?? "Something went wrong");
    this.name = "ClientError";
    this.code = flat.code ?? "INTERNAL";
    this.details = flat.details;
    this.retryable = flat.retryable ?? true;
  }
}

export function toClientError(cause: unknown): ClientError {
  if (cause instanceof ClientError) return cause;
  if (cause instanceof TypeError) {
    return new ClientError({ error: "IRO couldn't reach the local server", code: "INTERNAL", retryable: true, details: cause.message });
  }
  return new ClientError({ error: "Something went wrong", details: cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause) });
}

export async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(input, init); }
  catch (cause) { throw toClientError(cause); }
  let payload: unknown = null;
  try { payload = await response.json(); }
  catch { /* empty or non-JSON body */ }
  if (!response.ok) {
    const body = (payload ?? {}) as AnyErrorPayload;
    throw new ClientError(typeof body.error === "object" && body.error !== null ? body : { ...body, error: (body as { error?: string }).error ?? `Request failed (${response.status})` });
  }
  // v1 responses wrap their result in `{ data }`; legacy routes return it bare.
  if (payload && typeof payload === "object" && "data" in payload && Object.keys(payload).every((key) => key === "data" || key === "nextCursor")) return (payload as { data: T }).data;
  return payload as T;
}

export function postJson<T>(input: string, body?: unknown) {
  return requestJson<T>(input, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
}

/** Reads a newline-delimited JSON stream and yields each parsed line. */
export async function* readNdjson<T>(response: Response): AsyncGenerator<T> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index: number;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line) yield JSON.parse(line) as T;
    }
  }
  const rest = buffer.trim();
  if (rest) yield JSON.parse(rest) as T;
}
