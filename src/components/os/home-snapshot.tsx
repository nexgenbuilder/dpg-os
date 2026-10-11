import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Bot,
  Calculator,
  CheckCircle2,
  FileSignature,
  Images,
  MessagesSquare,
  Plus,
  Target,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import type { AppRole } from "@/lib/os-nav";
import { money, OsCard, OsPill } from "@/components/os/os-ui";

export const PRICE_ROLES: AppRole[] = [
  "owner_admin",
  "estimator",
  "sales_rep",
  "business_development",
  "project_manager",
  "accounting",
];
export const EDIT_ROLES: AppRole[] = ["owner_admin", "estimator", "sales_rep", "business_development"];

export function hasAny(roles: AppRole[] | undefined, allowed: AppRole[]) {
  return (roles ?? []).some((r) => allowed.includes(r));
}

type QuickAction = { label: string; to: string; icon: LucideIcon; roles?: AppRole[] };
const QUICK: QuickAction[] = [
  { label: "New lead", to: "/os/leads", icon: Target, roles: ["owner_admin", "sales_rep", "business_development"] },
  { label: "New estimate", to: "/os/estimating", icon: Calculator, roles: EDIT_ROLES },
  { label: "Proposal Studio", to: "/os/proposals", icon: FileSignature },
  { label: "Approvals", to: "/os/approvals", icon: CheckCircle2 },
  { label: "Log communication", to: "/os/communications", icon: MessagesSquare },
  { label: "Media Studio", to: "/os/media", icon: Images },
  { label: "Ask DPG", to: "/os/ask", icon: Bot },
];

export const STAGES = {
  estimates: ["DRAFT", "IN_REVIEW"],
  proposals: ["APPROVED", "SENT"],
  won: ["ACCEPTED"],
} as const;

export function useStudioSnapshot() {
  return useQuery({
    queryKey: ["studio-snapshot"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estimate_versions")
        .select("id, status, selling_price, version_number, updated_at, estimate:estimate_id(name, estimate_code)")
        .in("status", ["DRAFT", "IN_REVIEW", "APPROVED", "SENT", "ACCEPTED"])
        .order("updated_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function HomeSnapshot() {
  const { data: session } = useOsSession();
  const roles = session?.roles;
  const showPrice = hasAny(roles, PRICE_ROLES);
  const { data: versions = [], isLoading } = useStudioSnapshot();
  const { data: approvals } = useQuery({
    queryKey: ["approvals-count"],
    queryFn: async () => {
      const [rev, co] = await Promise.all([
        supabase.from("estimate_versions").select("id", { count: "exact", head: true }).eq("status", "IN_REVIEW"),
        supabase.from("change_orders").select("id", { count: "exact", head: true }).in("status", ["DRAFT", "SENT"]),
      ]);
      return { review: rev.count ?? 0, changeOrders: co.count ?? 0 };
    },
  });

  const count = (s: readonly string[]) => versions.filter((v) => s.includes(v.status)).length;
  const sum = (s: readonly string[]) =>
    versions.filter((v) => s.includes(v.status)).reduce((t, v) => t + Number(v.selling_price || 0), 0);
  const recent = versions.slice(0, 5);
  const actions = QUICK.filter((a) => !a.roles || hasAny(roles, a.roles));
  const pendingTotal = (approvals?.review ?? 0) + (approvals?.changeOrders ?? 0);

  return (
    <div className="mb-6 space-y-4">
      <nav aria-label="Quick actions" className="flex gap-2 overflow-x-auto pb-1">
        {actions.map((a) => (
          <Link
            key={a.label}
            to={a.to}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
          >
            <a.icon className="h-4 w-4" aria-hidden />
            {a.label}
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-3">
        <OsCard className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileSignature className="h-4 w-4 text-accent" aria-hidden /> Proposal Studio
            </h2>
            <Link to="/os/proposals" className="text-xs font-medium text-accent hover:underline">
              Open Studio →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Estimates", s: STAGES.estimates },
              { label: "Proposals out", s: STAGES.proposals },
              { label: "Accepted", s: STAGES.won },
            ].map((k) => (
              <div key={k.label} className="rounded-lg bg-[var(--os-surface)] p-3">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className="text-xl font-semibold tabular-nums text-foreground">{isLoading ? "–" : count(k.s)}</p>
                {showPrice ? <p className="text-xs tabular-nums text-muted-foreground">{money(sum(k.s))}</p> : null}
              </div>
            ))}
          </div>
          <ul className="mt-3 divide-y divide-[var(--os-border)]">
            {recent.length === 0 && !isLoading ? (
              <li className="py-3 text-sm text-muted-foreground">No estimates or proposals in progress.</li>
            ) : null}
            {recent.map((v) => {
              const est = v.estimate as { name?: string; estimate_code?: string } | null;
              return (
                <li key={v.id}>
                  <Link
                    to="/os/proposal/$versionId"
                    params={{ versionId: v.id }}
                    className="flex items-center gap-3 py-2 text-sm hover:text-accent"
                  >
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {est?.name ?? "Untitled"} <span className="text-muted-foreground">· v{v.version_number}</span>
                    </span>
                    <OsPill label={v.status.replace("_", " ").toLowerCase()} tone={v.status === "ACCEPTED" ? "good" : "muted"} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </OsCard>

        <OsCard>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden /> Approvals
            </h2>
            <Link to="/os/approvals" className="text-xs font-medium text-accent hover:underline">
              Review →
            </Link>
          </div>
          <p className="text-3xl font-semibold tabular-nums text-foreground">{pendingTotal}</p>
          <p className="text-xs text-muted-foreground">waiting for a decision</p>
          <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
            <li>{approvals?.review ?? 0} estimates in internal review</li>
            <li>{approvals?.changeOrders ?? 0} change orders not yet approved</li>
          </ul>
          {hasAny(roles, EDIT_ROLES) ? (
            <Link
              to="/os/estimating"
              className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
            >
              <Plus className="h-4 w-4" aria-hidden /> Start an estimate
            </Link>
          ) : null}
        </OsCard>
      </div>
    </div>
  );
}
