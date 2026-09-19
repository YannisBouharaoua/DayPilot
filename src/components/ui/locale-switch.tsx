"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { locales, type Locale } from "@/lib/i18n";
import { requestJson } from "@/lib/client/api";

/** FR / EN switch. Persists the choice for the user, then re-renders everything in the new language. */
export function LocaleSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function choose(next: Locale) {
    if (next === locale || busy) return;
    setBusy(true);
    try { await requestJson("/api/v1/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale: next }) }); router.refresh(); }
    finally { setBusy(false); }
  }
  return <div className={`segmented ${compact ? "segmented-compact" : ""}`.trim()} role="group" aria-label={t.settings.language}>
    {locales.map((code) => <button key={code} type="button" className={code === locale ? "active" : ""} aria-pressed={code === locale} onClick={() => choose(code)} disabled={busy}>{compact ? code.toUpperCase() : code === "fr" ? t.settings.french : t.settings.english}</button>)}
  </div>;
}

