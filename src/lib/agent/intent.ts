/**
 * Decides whether a user request authorizes *sending* email, or only preparing
 * a draft. The rule is asymmetric on purpose: sending needs an explicit verb
 * ("send", "envoie"), everything else — including "write", "prepare", "reply",
 * or an ambiguous mix — resolves to the least dangerous action, a draft.
 */
export type EmailIntent = "draft" | "send";

const sendPatterns = [
  /\bsend(s|ing)?\b/i,
  /\benvoie[rsz]?\b/i,
  /\benvoyer\b/i,
  /\benvoyez\b/i,
  /\bexpédie[rz]?\b/i,
  /\bship (it|this|the (mail|email|message))\b/i,
];

const draftOnlyPatterns = [
  /\bdraft\b/i,
  /\bprepare\b/i,
  /\bprépar\w*/i,
  /\brédig\w*/i,
  /\bwrite\b/i,
  /\bécri[st]\w*/i,
  /\bbrouillon\b/i,
  /\bdon'?t send\b/i,
  /\bne (l'|pas )?envoie[sz]? pas\b/i,
  /\bwithout sending\b/i,
  /\bsans (l')?envoyer\b/i,
];

export function resolveEmailIntent(request: string): EmailIntent {
  const text = request.normalize("NFKC");
  const wantsSend = sendPatterns.some((pattern) => pattern.test(text));
  const wantsDraft = draftOnlyPatterns.some((pattern) => pattern.test(text));
  if (wantsSend && !wantsDraft) return "send";
  return "draft";
}

/** Environment key used to pass the resolved intent to the MCP subprocess. */
export const EMAIL_INTENT_ENV = "DAYPILOT_EMAIL_INTENT";

export function emailIntentFromEnv(env: Record<string, string | undefined> = process.env): EmailIntent {
  return env[EMAIL_INTENT_ENV] === "send" ? "send" : "draft";
}
