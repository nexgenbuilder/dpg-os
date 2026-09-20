import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { createLink } from "@tanstack/react-router";
import {
  Archive,
  ArrowUpRight,
  Check,
  DollarSign,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { OsButton } from "./os-form";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const icons = {
  open: Eye,
  edit: Pencil,
  delete: Trash2,
  archive: Archive,
  restore: RotateCcw,
  rate: DollarSign,
  add: Plus,
  save: Check,
};
const labels = {
  open: "Open",
  edit: "Edit",
  delete: "Delete",
  archive: "Archive",
  restore: "Restore",
  rate: "Update rate",
  add: "Add",
  save: "Save changes",
};

export function OsActionButton({
  action,
  children,
  className,
  ...props
}: ComponentProps<typeof OsButton> & { action: keyof typeof icons }) {
  const Icon = icons[action];
  return (
    <OsButton
      type="button"
      variant={action === "delete" ? "danger" : "ghost"}
      {...props}
      className={cn("min-h-10 shrink-0 whitespace-nowrap px-3 text-xs font-medium", className)}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      {children ?? labels[action]}
    </OsButton>
  );
}

const ActionAnchor = forwardRef<HTMLAnchorElement, ComponentProps<"a">>(
  ({ children, className, ...props }, ref) => (
    <a
      {...props}
      ref={ref}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-accent/10 hover:text-accent",
        className,
      )}
    >
      {children}
      <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
    </a>
  ),
);
ActionAnchor.displayName = "ActionAnchor";
export const OsActionLink = createLink(ActionAnchor);

export function OsActions({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div
      role="group"
      aria-label={label ?? "Record actions"}
      className="flex flex-wrap items-center gap-2"
    >
      {children}
    </div>
  );
}

export function OsConfirmAction({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  pending,
  error,
  destructive = false,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
  error?: string | undefined;
  destructive?: boolean;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel();
      }}
    >
      <AlertDialogContent className="os-root max-h-[90dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-xl border-[var(--os-border)] bg-[var(--os-card)] text-foreground">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <OsButton variant="ghost" disabled={pending}>
              Cancel
            </OsButton>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <OsButton
              variant={destructive ? "danger" : "primary"}
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                onConfirm();
              }}
            >
              {pending ? "Saving…" : confirmLabel}
            </OsButton>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
