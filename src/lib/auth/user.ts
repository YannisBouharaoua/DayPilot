/**
 * Who is acting. IRO is single-user today, so every request resolves
 * to the local owner; a hosted build replaces `currentUserId` with a session
 * lookup and nothing else has to change, because every query and every
 * proposal already carries a userId.
 */
export const LOCAL_USER_ID = "local";

/** Env override lets subprocesses (the MCP server) act as the same user as the web app. */
export const USER_ID_ENV = "DAYPILOT_USER_ID";

export async function currentUserId(env: Record<string, string | undefined> = process.env): Promise<string> {
  return env[USER_ID_ENV] || LOCAL_USER_ID;
}
