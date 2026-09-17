"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, UploadCloud } from "lucide-react";
import { EmptyState, ItemCard, PageHeading, SectionTitle, type Item } from "./ui";

type DocumentRecord = { id: string; filename: string; extractedText: string; createdAt: string };
export function DocumentsClient({ documents, items }: { documents: DocumentRecord[]; items: Item[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(""); setSuccess("");
    try { const form = new FormData(); form.set("file", file); const response = await fetch("/api/documents/upload", { method: "POST", body: form }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setSuccess(`${result.document.filename} analyzed. ${result.analysis.requiresAction ? "An action item was created." : "No action required."}`); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  return <><PageHeading eyebrow="SOURCES / DOCUMENTS" title="Documents" description="Drop a PDF to turn an explicit request or deadline into a clear action." action={<a className="secondary-button" href="/api/documents/demo-pdf"><Download size={16}/> Download demo PDF</a>}/><div className={`drop-zone ${dragging ? "dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files[0]); }}><div className="drop-icon"><UploadCloud size={28}/></div><h2>{busy ? "Analyzing PDF..." : "Drop your PDF here"}</h2><p>Text based PDFs up to 10 MB. Files stay on this computer.</p><button className="secondary-button" onClick={() => input.current?.click()} disabled={busy}>Choose file</button><input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => void upload(event.target.files?.[0])}/></div>{error && <div className="error-box">{error}</div>}{success && <div className="success-box">{success}</div>}<div className="documents-grid"><section className="panel"><SectionTitle title="Stored documents" count={documents.length}/>{documents.length ? documents.map((document) => <div className="document-row" key={document.id}><FileText size={19}/><div><strong>{document.filename}</strong><p>{document.extractedText.slice(0, 180)}{document.extractedText.length > 180 ? "…" : ""}</p></div></div>) : <EmptyState icon={FileText} title="No PDFs yet" detail="Upload a PDF or try the downloadable demo file."/>}</section><section className="panel"><SectionTitle title="Document actions" count={items.length}/>{items.length ? <div className="item-list">{items.map((item) => <ItemCard key={item.id} item={item}/>)}</div> : <EmptyState title="No document actions" detail="Explicit requests from analyzed PDFs appear here."/>}</section></div></>;
}
