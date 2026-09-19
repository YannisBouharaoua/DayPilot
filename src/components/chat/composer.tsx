"use client";
import { useEffect, useRef } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Orb, type OrbState } from "@/components/ui/orb";
import { useI18n } from "@/lib/i18n/context";

export function Composer({ value, onChange, onSubmit, busy, onStop, autoFocus = false, orbState = "idle", onFocusChange }: { value: string; onChange: (value: string) => void; onSubmit: () => void; busy: boolean; onStop?: () => void; autoFocus?: boolean; orbState?: OrbState; onFocusChange?: (focused: boolean) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { t } = useI18n();
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${Math.min(200, Math.max(44, node.scrollHeight))}px`;
  }, [value]);

  return <form className="composer" onSubmit={(event) => { event.preventDefault(); if (!busy) onSubmit(); }}>
    <label htmlFor="chat-input" className="visually-hidden">{t.chat.send}</label>
    <div className="composer-box">
      <Orb size="sm" state={orbState}/>
      <textarea ref={ref} id="chat-input" className="composer-input" value={value} rows={1} autoFocus={autoFocus} disabled={busy}
        placeholder={t.chat.placeholder} onFocus={() => onFocusChange?.(true)} onBlur={() => onFocusChange?.(false)}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy && value.trim()) onSubmit(); } }}/>
      {busy && onStop ? <Button size="sm" variant="secondary" onClick={onStop}><Square aria-hidden="true"/> {t.chat.stop}</Button>
        : <Button type="submit" variant="primary" icon disabled={busy || !value.trim()} aria-label={t.chat.send}><ArrowUp aria-hidden="true"/></Button>}
    </div>
    <div className="composer-bar"><span className="composer-hint">{t.chat.hint}</span></div>
  </form>;
}
