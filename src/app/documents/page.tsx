import { db } from "@/lib/db";
import { DocumentsClient } from "@/components/documents-client";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function DocumentsPage() {
  const [documents, items] = await Promise.all([
    db.document.findMany({ orderBy: { createdAt: "desc" } }),
    db.actionItem.findMany({ where: { sourceType: "document" }, orderBy: { createdAt: "desc" } }),
  ]);
  return <DocumentsClient documents={JSON.parse(JSON.stringify(documents))} items={JSON.parse(JSON.stringify(items))}/>;
}
