/** Heading for a page section that is not itself a card. */
export function SectionHeader({ id, title, count, subtitle, action }: { id?: string; title: string; count?: number; subtitle?: string; action?: React.ReactNode }) {
  return <div className="section-header">
    <div><div><h2 id={id}>{title}</h2>{count !== undefined && <span className="count" aria-label={`${count} items`}>{count}</span>}</div>{subtitle && <p>{subtitle}</p>}</div>
    {action}
  </div>;
}
