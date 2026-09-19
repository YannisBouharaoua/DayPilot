"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

export type Toast = { id: number; title: string; description?: string; tone?: "success" | "danger" | "info"; action?: { label: string; href: string } };
type ToastInput = Omit<Toast, "id">;
const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

/** `const toast = useToast(); toast({ title: "Draft created", action: { label: "Open", href: "/approvals" } })` */
export function useToast() { return useContext(ToastContext); }

const icons = { success: CheckCircle2, danger: AlertTriangle, info: Info } as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const { t } = useI18n();
  const counter = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);
  const push = useCallback((input: ToastInput) => {
    const id = ++counter.current;
    setToasts((current) => [...current.slice(-3), { ...input, id }]);
    setTimeout(() => dismiss(id), input.tone === "danger" ? 8000 : 5000);
  }, [dismiss]);
  const value = useMemo(() => push, [push]);
  return <ToastContext.Provider value={value}>
    {children}
    <div className="toaster" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = icons[toast.tone ?? "info"];
        return <div key={toast.id} className={`toast toast-${toast.tone ?? "info"}`} role="status">
          <Icon aria-hidden="true"/>
          <div className="toast-body"><strong>{toast.title}</strong>{toast.description && <p>{toast.description}</p>}{toast.action && <Link href={toast.action.href} className="btn-link" onClick={() => dismiss(toast.id)}>{toast.action.label}</Link>}</div>
          <button type="button" className="toast-close" aria-label={t.common.dismiss} onClick={() => dismiss(toast.id)}><X aria-hidden="true"/></button>
        </div>;
      })}
    </div>
  </ToastContext.Provider>;
}
