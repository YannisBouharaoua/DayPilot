"use client";
import { useEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible dialog: labelled, modal, focus trapped, Escape and backdrop close
 * (unless `busy`), focus restored to the opener on unmount.
 */
export function Modal({ title, description, children, footer, onClose, busy = false, initialFocus }: {
  title: string; description?: string; children?: React.ReactNode; footer?: React.ReactNode; onClose: () => void; busy?: boolean;
  /** Ref of the control that should receive focus when the dialog opens (defaults to the first focusable). */
  initialFocus?: React.RefObject<HTMLElement | null>;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const node = panel.current;
    const focusables = () => Array.from(node?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    (initialFocus?.current ?? focusables()[0] ?? node)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = previousOverflow; opener?.focus?.(); };
  }, [busy, onClose, initialFocus]);

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div ref={panel} className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby={description ? "modal-description" : undefined} tabIndex={-1}>
      <div className="modal-header"><h2 id="modal-title">{title}</h2>{description && <p id="modal-description">{description}</p>}</div>
      {children && <div className="modal-body">{children}</div>}
      {footer && <div className="modal-footer">{footer}</div>}
    </div>
  </div>;
}
