import { redirect } from "next/navigation";

/** Legacy URL kept for bookmarks; the approvals screen lives at /approvals. */
export default async function LegacyActionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const action = typeof params.action === "string" ? `?action=${encodeURIComponent(params.action)}` : "";
  redirect(`/approvals${action}`);
}
