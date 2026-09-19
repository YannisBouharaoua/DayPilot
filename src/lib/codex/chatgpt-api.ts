import { AppError } from "@/lib/errors/app-error";
import { runtimeId } from "@/lib/agent/runtime";
import { codex } from "./client";
import { codexAccounts } from "./manager";
import { userCodexStatus, codexStatus, type CodexStatus } from "@/lib/status/connections";

/**
 * "Connect ChatGPT" as the product sees it. With the codex-user runtime every
 * call is scoped to the user's own Codex; with the legacy runtime the single
 * machine-wide Codex is used (still device-code login), so the UI is the same.
 */
export type ChatGptStatusDTO = CodexStatus & { runtime: "codex-legacy" | "codex-user" };

export async function chatGptStatus(userId: string): Promise<ChatGptStatusDTO> {
  const runtime = runtimeId();
  const status = runtime === "codex-user" ? await userCodexStatus(userId) : await codexStatus();
  return { ...status, runtime };
}

export async function startChatGptLogin(userId: string) {
  if (runtimeId() === "codex-user") return codexAccounts().startLogin(userId);
  const started = await codex.startDeviceLogin();
  return { verificationUrl: started.verificationUrl, userCode: started.userCode, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
}

export async function cancelChatGptLogin(userId: string) {
  if (runtimeId() === "codex-user") return codexAccounts().cancelLogin(userId);
  throw new AppError("INVALID_STATE", "Cancelling is only available for per-user connections");
}

/** Full revocation for this user. Legacy mode has no per-user credential to revoke. */
export async function disconnectChatGPT(userId: string) {
  if (runtimeId() === "codex-user") return codexAccounts().disconnect(userId);
  throw new AppError("INVALID_STATE", "Disconnecting is only available for per-user connections");
}
