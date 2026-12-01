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

const TOUR_COPY: Record<string, { summary: string; tip: string }> = {
  "/os": {
    summary: "Your daily briefing shows what changed since your last visit, tasks due today, and quick actions for your role.",
    tip: "Start here each morning to see overdue tasks, unread messages and items waiting on you.",
  },
  "/os/leads": {
    summary: "Every website inquiry and referral lands here. Qualify leads, log calls, and convert them into opportunities.",
    tip: "Open a lead to convert it into a customer, property and sales opportunity in one step.",
  },
  "/os/opportunities": {
    summary: "Track active deals from site visit through design, estimating, proposal and won.",
    tip: "Move an opportunity into Estimating to start a bid directly from the deal.",
  },
  "/os/proposals": {
    summary: "Build bids, compare estimate versions, run what-if scenarios, and generate branded customer-safe PDF proposals.",
    tip: "Internal costs stay hidden from customer proposals. Lock a version when it is ready to send.",
  },
  "/os/approvals": {
    summary: "Review and approve pending bid changes, change orders and Ask DPG action requests.",
    tip: "Nothing changes a live record until a person approves it here.",
  },
  "/os/projects": {
    summary: "Manage active jobs, milestones, change orders, job-site materials, and the full project timeline.",
    tip: "Use the History tab on any project to see every communication, task, bid, photo and decision in one place.",
  },
  "/os/tasks": {
    summary: "Create, assign and complete to-dos tied to leads, opportunities or projects.",
    tip: "Filter by your own tasks or overdue items to stay ahead of deadlines.",
  },
  "/os/messages": {
    summary: "Private internal team chat with direct messages, group threads and record-linked chats.",
    tip: "Use @mentions to notify a teammate, flag key decisions, or turn any message into a task.",
  },
  "/os/media": {
    summary: "Upload job-site photos and videos, link them to projects or proposals, and control who can see them.",
    tip: "Keep internal site photos set to Internal; mark finished work Client-shareable or Website.",
  },
  "/os/contacts": {
    summary: "Your directory of homeowners, architects, builders and partners with full contact history.",
    tip: "Link contacts to companies and properties so everyone sees the full relationship.",
  },
  "/os/companies": {
    summary: "Track general contractors, builders, designers, suppliers and partner firms.",
    tip: "Open any company to see its people, properties and active projects.",
  },
  "/os/relationships": {
    summary: "Manage referral partners and strategic trade relationships by tier.",
    tip: "Log check-ins to keep top referral partners warm.",
  },
  "/os/properties": {
    summary: "Every job site address, lot details and linked projects live here.",
    tip: "Properties keep site notes and history attached even across repeat projects.",
  },
  "/os/materials": {
    summary: "Maintain vendor price lists, material classes and unit pricing for estimating.",
    tip: "Add your real vendor quotes here so bids pull verified material prices.",
  },
  "/os/labor": {
    summary: "Store crew labor classes, hourly rates and subcontractor pricing.",
    tip: "Rate updates keep historical bids intact while new bids use current rates.",
  },
  "/os/financials": {
    summary: "Track invoices, customer payments, project expenses and past-due balances.",
    tip: "Review overdue invoices here or from your Home briefing.",
  },
  "/os/reports": {
    summary: "Read-only pipeline, estimating and project performance summaries.",
    tip: "All numbers come directly from live CRM, bid and project records.",
  },
  "/os/ask": {
    summary: "Ask DPG answers questions from your real records, drafts bids, searches media, and supports live voice.",
    tip: "You can also open Ask DPG from any page using the floating button in the bottom-right corner.",
  },
  "/os/communications": {
    summary: "Log customer calls, emails and site notes linked to leads, opportunities and projects.",
    tip: "Tag teammates with @mentions when someone needs to follow up.",
  },
  "/os/notifications": {
    summary: "All @mentions, task assignments and team alerts appear here.",
    tip: "Click any notification to jump straight to the record.",
  },
  "/os/blog": {
    summary: "Write, review and publish articles for the DPG Journal on the public website.",
    tip: "Add photos and videos from Media Studio directly into posts.",
  },
  "/os/automations": {
    summary: "View automation templates and integration status.",
    tip: "External email and SMS sending stay off until your sending domain is connected.",
  },
  "/os/admin": {
    summary: "Add team members, assign or change permissions, deactivate accounts and review the audit log.",
    tip: "Both Dave (Owner) and Silvia (Admin) can manage permissions for the team.",
  },
};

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