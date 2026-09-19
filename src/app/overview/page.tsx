import { loadOverview } from "@/lib/api/loaders";
import { currentUserId } from "@/lib/auth/user";
import { resolveLocale } from "@/lib/i18n/server";
import { Overview } from "@/components/overview/overview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** "Today": the same read model the API serves at GET /api/v1/overview. */
export default async function OverviewPage() {
  const userId = await currentUserId();
  const [overview, locale] = await Promise.all([loadOverview(userId), resolveLocale(userId)]);
  return <Overview sections={overview.sections} pending={overview.awaiting} openTasks={overview.kpis.openTasks} lastBrief={overview.lastBrief} locale={locale}/>;
}
