import type { ComponentPropsWithoutRef, ElementType } from "react";

type CardProps<T extends ElementType = "div"> = { as?: T; tone?: "default" | "accent" | "lime" | "muted"; interactive?: boolean; className?: string } & Omit<ComponentPropsWithoutRef<T>, "as">;

/** White surface with a hairline border. `tone` is reserved for the one or two elements that deserve color. */
export function Card<T extends ElementType = "div">({ as, tone = "default", interactive = false, className = "", ...props }: CardProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return <Tag className={`card ${tone === "default" ? "" : `card-${tone}`} ${interactive ? "card-interactive" : ""} ${className}`.replace(/\s+/g, " ").trim()} {...props}/>;
}

export function CardHeader({ className = "", ...props }: ComponentPropsWithoutRef<"div">) {
  return <div className={`card-header ${className}`.trim()} {...props}/>;
}

/** Title + optional count and description, stacked. Actions go as `children` of CardHeader after this. */
export function CardTitle({ id, children, count, description, small = false }: { id?: string; children: React.ReactNode; count?: number; description?: string; small?: boolean }) {
  return <div className="card-header-main">
    <div><h2 id={id} className={`card-title ${small ? "card-title-sm" : ""}`.trim()}>{children}</h2>{count !== undefined && <span className="count" aria-label={`${count} items`}>{count}</span>}</div>
    {description && <p className="card-description">{description}</p>}
  </div>;
}

export function CardDescription({ className = "", ...props }: ComponentPropsWithoutRef<"p">) {
  return <p className={`card-description ${className}`.trim()} {...props}/>;
}

export function CardContent({ flush = false, className = "", ...props }: { flush?: boolean } & ComponentPropsWithoutRef<"div">) {
  return <div className={`card-content ${flush ? "card-content-flush" : ""} ${className}`.replace(/\s+/g, " ").trim()} {...props}/>;
}

export function CardFooter({ spread = false, className = "", ...props }: { spread?: boolean } & ComponentPropsWithoutRef<"div">) {
  return <div className={`card-footer ${spread ? "card-footer-start" : ""} ${className}`.replace(/\s+/g, " ").trim()} {...props}/>;
}
