import Link from "next/link";

export function SectionHeading({ title, action }: { title: string; action?: { label: string; href: string } }) {
  return <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold tracking-tight">{title}</h2>{action && <Link className="text-sm font-medium text-accent" href={action.href}>{action.label}</Link>}</div>;
}
