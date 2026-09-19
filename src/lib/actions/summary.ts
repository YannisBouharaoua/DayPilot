/** One line for a proposal: "Subject → someone@example.com", or the event/task title. Safe on server and client. */
export function proposalSummary(action: { arguments: string }) {
  try {
    const args = JSON.parse(action.arguments) as Record<string, unknown>;
    const main = [args.subject, args.title].find((value): value is string => typeof value === "string") ?? null;
    const target = typeof args.to === "string" ? ` → ${args.to}` : "";
    return main ? `${main}${target}` : null;
  } catch { return null; }
}
