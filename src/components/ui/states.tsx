"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, RefreshCw } from "lucide-react";
import type { ClientError } from "@/lib/client/api";
import { useI18n } from "@/lib/i18n/context";
import type { Dictionary } from "@/lib/i18n";
import { Button } from "./button";
export { EmptyState } from "./empty-state";

export function Skeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return <div className={`skeleton-group ${className}`} aria-hidden="true">{Array.from({ length: lines }, (_, index) => <span key={index} className="skeleton-line" style={{ width: `${88 - (index % 3) * 18}%` }}/>)}</div>;
}

/** A live, phase-based progress indicator. No percentages: each label reflects a real step. */
export function LoadingState({ label, steps, current }: { label: string; steps?: string[]; current?: string }) {
  return <div className="loading" role="status" aria-live="polite">
    <span className="spinner" aria-hidden="true"/>
    <div>
      <strong>{label}</strong>
      {steps && <ol className="steps">{steps.map((step) => <li key={step} className={step === current ? "current" : steps.indexOf(step) < steps.indexOf(current ?? "") ? "done" : ""}>{step}</li>)}</ol>}
    </div>
  </div>;
}

type ErrorLike = { message: string; code?: string; details?: string; retryable?: boolean };

/**
 * Server messages are English; in another language we show the stable
 * translation of the error code instead, and keep the original under
 * "Developer details" so nothing is lost.
 */
export function localizedError(error: ErrorLike, t: Dictionary) {
  if (t.locale === "en" || !error.code) return { message: error.message, details: error.details };
  const translated = t.errors.byCode[error.code];
  if (!translated) return { message: error.message, details: error.details };
  return { message: translated, details: error.details ?? (error.message !== translated ? error.message : undefined) };
}

export function ErrorState({ error, onRetry, compact = false }: { error: ClientError | ErrorLike | null; onRetry?: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  if (!error) return null;
  const shown = localizedError(error, t);
  const hint = hintFor(error.message, t);
  return <div className={`callout callout-danger ${compact ? "callout-compact" : ""}`.trim()} role="alert">
    <AlertTriangle aria-hidden="true"/>
    <div className="callout-body">
      <strong>{shown.message}</strong>
      {hint && <p>{hint}</p>}
      {shown.details && <button type="button" className="error-details" onClick={() => setOpen(!open)} aria-expanded={open}><ChevronDown className={open ? "rotated" : ""} aria-hidden="true"/> {t.common.devDetails}</button>}
      {shown.details && open && <pre className="error-block">{shown.details}</pre>}
    </div>
    {onRetry && (error.retryable ?? true) && <div className="callout-actions"><Button size="sm" onClick={onRetry}><RefreshCw aria-hidden="true"/> {t.common.retry}</Button></div>}
  </div>;
}

function hintFor(message: string, t: Dictionary) {
  if (/usage limit/i.test(message)) return t.errors.hints.usageLimit;
  if (/codex is unavailable/i.test(message)) return t.errors.hints.codexUnavailable;
  if (/connect chatgpt/i.test(message)) return t.errors.hints.connectChatgpt;
  if (/google is not connected/i.test(message)) return t.errors.hints.googleDisconnected;
  if (/google is not configured/i.test(message)) return t.errors.hints.googleNotConfigured;
  if (/couldn't reach the local server/i.test(message)) return t.errors.hints.server;
  return null;
}

export function SuccessNote({ children }: { children: React.ReactNode }) {
  return <div className="callout callout-success" role="status"><CheckCircle2 aria-hidden="true"/><span className="callout-body">{children}</span></div>;
}
