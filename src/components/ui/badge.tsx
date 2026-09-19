import type { ComponentPropsWithoutRef } from "react";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "brand" | "outline";

/** Small pill. Tone carries meaning; keep the palette quiet. */
export function Badge({ tone = "neutral", dot = false, className = "", ...props }: { tone?: BadgeTone; dot?: boolean } & ComponentPropsWithoutRef<"span">) {
  return <span className={`badge badge-${tone} ${dot ? "badge-dot" : ""} ${className}`.replace(/\s+/g, " ").trim()} {...props}/>;
}
