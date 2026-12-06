import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight font-semibold tracking-[-0.015em] text-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-[68ch] text-ink-2">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/* How many things a section holds, set beside its title rather than in brackets. */
export function Count({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={cn(
        "tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-hover px-1.5 text-xs font-medium text-ink-2",
        className,
      )}
    >
      {n.toLocaleString("en-US")}
    </span>
  );
}

export function Section({
  title,
  count,
  description,
  actions,
  children,
  className,
  id,
}: {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("scroll-mt-20", className)}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
            {title}
            {count !== undefined && <Count n={count} />}
          </h2>
          {description && <p className="mt-0.5 text-ink-2">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-lg border border-line bg-surface", className)}>{children}</div>;
}

/*
  Nothing to show: an empty stretch of lane. Quieter than a panel, so it reads as an absence
  rather than as content, and left-aligned with the section it sits in.
*/
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface/50 px-5 py-4">
      <span aria-hidden className="mb-2.5 flex gap-1">
        <span className="h-[3px] w-4 rounded-full bg-ink-3/45" />
        <span className="h-[3px] w-4 rounded-full bg-ink-3/30" />
        <span className="h-[3px] w-2.5 rounded-full bg-ink-3/15" />
      </span>
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="mt-0.5 max-w-[68ch] text-ink-2">{children}</div>}
    </div>
  );
}
