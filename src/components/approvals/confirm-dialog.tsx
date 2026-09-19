"use client";
import { useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useI18n } from "@/lib/i18n/context";
import type { SummaryRow } from "./fields";

/** Second look before an irreversible action. Shows every field, including the full message, so nothing is approved unseen. */
export function ConfirmDialog({ title, cta, icon, busy, summary, onCancel, onConfirm }: {
  title: string; cta: string; icon: React.ReactNode; busy: boolean; summary: SummaryRow[]; onCancel: () => void; onConfirm: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const { t } = useI18n();
  return <Modal title={title} description={t.confirm.check} onClose={onCancel} busy={busy} initialFocus={confirmRef}
    footer={<>
      <Button variant="ghost" onClick={onCancel} disabled={busy}>{t.common.cancel}</Button>
      <Button ref={confirmRef} variant="danger" onClick={onConfirm} disabled={busy} aria-busy={busy}>{icon}{cta}</Button>
    </>}>
    <dl className="modal-summary">{summary.map((row) => <div key={row.label}><dt>{row.label}</dt><dd className={row.multiline ? "multiline" : ""}>{row.value}</dd></div>)}</dl>
    <p className="modal-note"><AlertTriangle aria-hidden="true"/> {t.confirm.irreversible}</p>
  </Modal>;
}
