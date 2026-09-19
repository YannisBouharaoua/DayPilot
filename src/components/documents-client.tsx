"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, UploadCloud } from "lucide-react";
import { requestJson, toClientError, ClientError } from "@/lib/client/api";
import { useI18n } from "@/lib/i18n/context";
import { ItemCard } from "./ui/item-card";
import { PageHeader } from "./layout/page-header";
import { Button, LinkButton } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { EmptyState, ErrorState, LoadingState, SuccessNote } from "./ui/states";
import type { Item } from "./ui/types";

type DocumentRecord = { id: string; filename: string; extractedText: string; createdAt: string };
type UploadResult = { document: Pick<DocumentRecord, "id" | "filename" | "createdAt">; analysis: { requiresAction: boolean } };

export function DocumentsClient({ documents, items }: { documents: DocumentRecord[]; items: Item[] }) {
  const router = useRouter();
  const { t, format } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientError | null>(null);
  const [success, setSuccess] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(null); setSuccess("");
    try {
      const form = new FormData(); form.set("file", file);
      const result = await requestJson<UploadResult>("/api/v1/documents", { method: "POST", body: form });
      setSuccess(t.documents.analyzed(result.document.filename, result.analysis.requiresAction));
      router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  return <div className="stack stack-lg">
    <PageHeader title={t.documents.title} description={t.documents.description}
      actions={<LinkButton href="/api/documents/demo-pdf"><Download aria-hidden="true"/> {t.documents.demoPdf}</LinkButton>}/>

    <div className={`dropzone ${dragging ? "dragging" : ""} ${busy ? "busy" : ""}`.replace(/\s+/g, " ").trim()} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files[0]); }}>
      <span className="icon-tile icon-tile-brand dropzone-icon"><UploadCloud aria-hidden="true"/></span>
      {busy ? <LoadingState label={t.documents.extracting}/> : <div className="dropzone-copy"><strong>{t.documents.drop}</strong><span>{t.documents.dropDetail}</span></div>}
      <Button onClick={() => input.current?.click()} disabled={busy}>{t.documents.choose}</Button>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => void upload(event.target.files?.[0])} aria-label={t.documents.chooseAria}/>
    </div>
    <ErrorState error={error}/>
    {success && <SuccessNote>{success}</SuccessNote>}

    <div className="grid grid-stretch">
      <Card as="section" className="col-5" aria-labelledby="stored-docs">
        <CardHeader><CardTitle id="stored-docs" count={documents.length} small>{t.documents.stored}</CardTitle></CardHeader>
        <CardContent flush>
          {documents.length ? <div className="rows">{documents.map((document) => <div className="row" key={document.id}>
            <span className="icon-tile"><FileText aria-hidden="true"/></span>
            <div className="row-main">
              <span className="row-title">{document.filename}</span>
              <span className="row-meta">{format.when(document.createdAt)}</span>
              <p className="row-text doc-excerpt">{document.extractedText.slice(0, 180)}{document.extractedText.length > 180 ? "…" : ""}</p>
            </div>
          </div>)}</div>
            : <EmptyState compact icon={FileText} title={t.documents.noPdfTitle} detail={t.documents.noPdfDetail} action={<LinkButton size="sm" href="/api/documents/demo-pdf"><Download aria-hidden="true"/> {t.documents.downloadDemo}</LinkButton>}/>}
        </CardContent>
      </Card>
      <Card as="section" className="col-7" aria-labelledby="doc-actions">
        <CardHeader><CardTitle id="doc-actions" count={items.length} small>{t.documents.actions}</CardTitle></CardHeader>
        <CardContent flush>
          {items.length ? <div className="rows">{items.map((item) => <ItemCard key={item.id} item={item}/>)}</div>
            : <EmptyState compact title={t.documents.noActionsTitle} detail={t.documents.noActionsDetail}/>}
        </CardContent>
      </Card>
    </div>
  </div>;
}
