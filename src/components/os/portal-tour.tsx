import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Compass, ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { canSee, navGroups, type AppRole } from "@/lib/os-nav";

type TourStep = {
  to: string;
  title: string;
  summary: string;
  tip: string;
};

import { TOUR_COPY } from "@/lib/agent-core/workspace-tour";

export function PortalTour({
  open,
  onOpenChange,
  userId,
  roles,
  completedAt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  roles: AppRole[];
  completedAt: string | null;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);

  const steps = useMemo<TourStep[]>(() => {
    const list: TourStep[] = [];
    for (const group of navGroups) {
      for (const item of group.items) {
        if (!canSee(item, roles)) continue;
        const copy = TOUR_COPY[item.to];
        if (!copy) continue;
        list.push({ to: item.to, title: item.label, summary: copy.summary, tip: copy.tip });
      }
    }
    return list;
  }, [roles]);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const step = steps[index];
  if (!step) return null;

  async function markComplete() {
    onOpenChange(false);
    if (!completedAt) {
      await supabase
        .from("profiles")
        .update({ tour_completed_at: new Date().toISOString() })
        .eq("id", userId);
      queryClient.invalidateQueries({ queryKey: ["os-session"] });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : markComplete())}>
      <DialogContent className="os-root max-w-lg border-[var(--os-border)] bg-[var(--os-card)] text-foreground">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.14em] text-accent">
            <Compass className="h-3.5 w-3.5" /> Portal tour
          </span>
          <span>
            Step {index + 1} of {steps.length}
          </span>
        </div>

        <DialogTitle className="display mt-1 text-2xl">{step.title}</DialogTitle>
        <DialogDescription className="text-sm leading-relaxed text-foreground">
          {step.summary}
        </DialogDescription>

        <div className="rounded-md border border-[var(--os-border)] bg-[var(--os-panel)] p-3 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Tip: </span>
          {step.tip}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              navigate({ to: step.to });
              onOpenChange(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[var(--os-border)] px-3 py-2 text-xs font-medium text-foreground hover:border-accent"
          >
            Open {step.title} <ExternalLink className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              navigate({ to: "/os/sops" });
              onOpenChange(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[var(--os-border)] px-3 py-2 text-xs font-medium text-accent hover:border-accent"
          >
            Open SOPs
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-sm border border-[var(--os-border)] px-3 py-2 text-xs font-medium text-foreground disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            {index < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-sm bg-accent px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-accent-foreground"
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={markComplete}
                className="rounded-sm bg-accent px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-accent-foreground"
              >
                Finish tour
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}