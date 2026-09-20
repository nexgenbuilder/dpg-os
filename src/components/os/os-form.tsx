import type { ReactNode } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

import { cn } from "@/lib/utils";

const controlBase =
  "h-10 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent";

export function OsInput({
  label,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="block min-w-0">
      {label ? (
        <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      ) : null}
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
      {label ? (
        <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      ) : null}
      <select {...props} className={cn(controlBase, className)}>
        {children}
      </select>
    </label>
  );
}

export function OsTextarea({
  label,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block min-w-0">
      {label ? (
        <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      ) : null}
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
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
    />
  );
}

export function OsDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="os-root max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-xl border-[var(--os-border)] bg-[var(--os-card)] p-5 text-foreground"
        aria-describedby={undefined}
      >
        <DialogTitle className="pr-8 text-xl font-semibold">{title}</DialogTitle>
        <div>{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export function OsTable({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--os-border)]">
            {head.map((h) => (
              <th key={h} className="px-2 py-3 text-xs font-medium text-muted-foreground">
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
