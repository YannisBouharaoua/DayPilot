import Link from "next/link";
import type { ComponentProps, ComponentPropsWithoutRef } from "react";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "link";
export type ButtonSize = "sm" | "md" | "lg";

function classes(variant: ButtonVariant, size: ButtonSize, icon: boolean, className: string) {
  if (variant === "link") return `btn-link ${className}`.trim();
  return `btn btn-${variant} ${size === "md" ? "" : `btn-${size}`} ${icon ? "btn-icon" : ""} ${className}`.replace(/\s+/g, " ").trim();
}

type Shared = { variant?: ButtonVariant; size?: ButtonSize; icon?: boolean; className?: string };

/** The one button. `variant` sets intent; `icon` makes it square for a lone icon. */
export function Button({ variant = "secondary", size = "md", icon = false, className = "", type = "button", ...props }: Shared & ComponentProps<"button">) {
  return <button type={type} className={classes(variant, size, icon, className)} {...props}/>;
}

/** Same look, but a navigation. Internal hrefs use next/link; external ones a plain anchor. */
export function LinkButton({ variant = "secondary", size = "md", icon = false, className = "", href, external = false, ...props }: Shared & { href: string; external?: boolean } & Omit<ComponentPropsWithoutRef<"a">, "href">) {
  const cls = classes(variant, size, icon, className);
  if (external || href.startsWith("/api/")) return <a href={href} className={cls} {...props}/>;
  return <Link href={href} className={cls} {...props}/>;
}
