/** Initials avatar. Two letters max. */
export function Avatar({ name, size = "md", soft = false, className = "" }: { name: string; size?: "sm" | "md"; soft?: boolean; className?: string }) {
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
  return <span className={`avatar ${size === "sm" ? "avatar-sm" : ""} ${soft ? "avatar-soft" : ""} ${className}`.replace(/\s+/g, " ").trim()} aria-hidden="true">{initials}</span>;
}
