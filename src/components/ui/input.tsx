import type { ComponentPropsWithoutRef } from "react";

export function Input({ className = "", small = false, ...props }: { small?: boolean } & ComponentPropsWithoutRef<"input">) {
  return <input className={`input ${small ? "input-sm" : ""} ${className}`.replace(/\s+/g, " ").trim()} {...props}/>;
}

export function Textarea({ className = "", ...props }: ComponentPropsWithoutRef<"textarea">) {
  return <textarea className={`textarea ${className}`.trim()} {...props}/>;
}

export function Select({ className = "", ...props }: ComponentPropsWithoutRef<"select">) {
  return <select className={`select ${className}`.trim()} {...props}/>;
}

/** Label + control + optional hint, stacked with consistent spacing. */
export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return <div className="field"><label htmlFor={htmlFor} className="field-label">{label}</label>{children}{hint && <span className="field-hint">{hint}</span>}</div>;
}
