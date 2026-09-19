import { db } from "@/lib/db";
import { serialize } from "@/lib/serialize";
import { demoDocumentFilter, demoItemFilter } from "@/lib/runtime/mode";
import { DocumentsClient } from "@/components/documents-client";
import { currentUserId } from "@/lib/auth/user";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function DocumentsPage() {
  const userId = await currentUserId();
  const [documents, items] = await Promise.all([
    db.document.findMany({ where: { userId, ...demoDocumentFilter() }, orderBy: { createdAt: "desc" } }),
    db.actionItem.findMany({ where: { userId, sourceType: "document", ...demoItemFilter() }, orderBy: { createdAt: "desc" } }),
  ]);
  return <DocumentsClient documents={serialize(documents)} items={serialize(items)}/>;
}
