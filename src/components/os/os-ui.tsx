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
        {eyebrow ? (
          <p className="mb-1 text-xs font-medium text-muted-foreground">{eyebrow}</p>
        ) : null}
        <h1 className="text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function OsCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "os-panel rounded-xl border border-[var(--os-border)] bg-[var(--os-card)] p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function OsMetric({
  label,
  value,
  hint,
  accent,
  icon,
  action,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <OsCard className="p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {icon ? (
          <span
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent"
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "mt-2 text-2xl font-semibold tabular-nums leading-tight",
          accent ? "text-accent" : "text-foreground",
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
      {action ? <div className="mt-4 border-t border-[var(--os-border)] pt-3">{action}</div> : null}
    </OsCard>
  );
}

export function OsSectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-base font-semibold text-foreground">{children}</h2>;
}

export function OsBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div className="h-1.5 w-full rounded-full bg-[var(--os-surface)]">
      <div className="h-1.5 rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ModulePlaceholder({
  title,
  summary,
  items,
}: {
  title: string;
  summary: string;
  items: string[];
}) {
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

export function OsPill({
  label,
  tone = "muted",
}: {
  label: string;
  tone?: "muted" | "accent" | "warn" | "good";
}) {
  const tones: Record<string, string> = {
    muted: "border-[var(--os-border)] text-muted-foreground",
    accent: "border-accent/60 text-accent",
    warn: "border-destructive/60 text-destructive",
    good: "border-emerald-500/50 text-emerald-400",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        tones[tone],
      )}
    >
      {label}
    </span>
  );
}

export function OsTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-[var(--os-border)]">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          aria-pressed={active === t.id}
          className={cn(
            "-mb-px min-h-10 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            active === t.id
              ? "border-accent text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function OsFilterBar({
  options,
  active,
  onChange,
}: {
  options: { id: string; label: string; count?: number }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-pressed={active === o.id}
          className={cn(
            "min-h-10 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
            active === o.id
              ? "border-accent bg-accent text-accent-foreground"
              : "border-[var(--os-border)] text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
          {typeof o.count === "number" ? (
            <span className="ml-1.5 opacity-70">{o.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function OsField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 text-sm text-foreground">{value ?? "—"}</div>
    </div>
  );
}

export function OsEmpty({ message }: { message: string }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{message}</p>;
}

export function labelize(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .split("_")
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(" ");
}

export function shortDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function relativeDays(value: string | null | undefined): string {
  if (!value) return "No contact logged";
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}
