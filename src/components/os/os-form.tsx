import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const controlBase =
  "h-9 w-full border border-[var(--os-border)] bg-[var(--os-surface)] px-2.5 text-sm text-foreground outline-none focus:border-accent";

export function OsInput({ label, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="block min-w-0">
      {label ? <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span> : null}
      <input {...props} className={cn(controlBase, className)} />
    </label>
  );
}

export function OsSelect({
  label,
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      {label ? <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span> : null}
      <select {...props} className={cn(controlBase, className)}>
        {children}
      </select>
    </label>
  );
}

export function OsTextarea({ label, className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block min-w-0">
      {label ? <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span> : null}
      <textarea {...props} className={cn(controlBase, "h-auto min-h-20 py-2", className)} />
    </label>
  );
}

export function OsButton({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const variants = {
    primary: "border-accent bg-accent text-accent-foreground hover:opacity-90",
    ghost: "border-[var(--os-border)] text-muted-foreground hover:text-foreground",
    danger: "border-destructive/60 text-destructive hover:bg-destructive/10",
  };
  return (
    <button
      {...props}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 border px-3 text-[11px] font-bold uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
    />
  );
}

export function OsDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-sm sm:p-8">
      <div className="w-full max-w-2xl border border-[var(--os-border)] bg-[var(--os-card)] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="display text-xl">{title}</h2>
          <OsButton variant="ghost" onClick={onClose}>
            Close
          </OsButton>
        </div>
        {children}
      </div>
    </div>
  );
}

export function OsTable({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--os-border)]">
            {head.map((h) => (
              <th key={h} className="px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
