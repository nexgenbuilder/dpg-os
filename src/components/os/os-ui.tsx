import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function OsPageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="display mt-1 text-2xl leading-none text-foreground sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </div>
  );
}

export function OsCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-sm border border-[var(--os-border)] bg-[var(--os-card)] p-5", className)}>
      {children}
    </div>
  );
}

export function OsMetric({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <OsCard className="p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className={cn("display mt-2 text-2xl leading-none", accent ? "text-accent" : "text-foreground")}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
    </OsCard>
  );
}

export function OsSectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
      {children}
    </h2>
  );
}

export function OsBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-full rounded-full bg-[var(--os-surface)]">
      <div className="h-1.5 rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ModulePlaceholder({ title, summary, items }: { title: string; summary: string; items: string[] }) {
  return (
    <>
      <OsPageHeader eyebrow="DPG OS" title={title} subtitle={summary} />
      <OsCard>
        <p className="text-sm text-muted-foreground">
          This module is part of the build and arrives in an upcoming sprint. It will include:
        </p>
        <ul className="mt-4 space-y-2">
          {items.map((item) => (
            <li key={item} className="flex gap-3 text-sm text-foreground">
              <span className="mt-2 h-1 w-3 shrink-0 bg-accent" />
              {item}
            </li>
          ))}
        </ul>
      </OsCard>
    </>
  );
}

export function money(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}
