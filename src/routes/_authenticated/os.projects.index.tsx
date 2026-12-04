import { ConstructionPortfolioCard } from "@/components/os/construction-portfolio-card";
import { calcProjectBudget } from "@/lib/estimating/calc";
import { OsActions, OsActionLink, OsActionButton } from "@/components/os/os-actions";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { loadChangeOrderBudgetRows } from "@/lib/project-schema";
import {
  labelize,
  money,
  OsBar,
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsMetric,
  OsPageHeader,
  OsPill,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/projects/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Projects — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: ProjectsPage,
});

export function useProjects() {
  return useQuery({
    queryKey: ["os-projects"],
    queryFn: async () => {
      const [projects, profiles, changeOrders, invoices, payments] = await Promise.all([
        supabase
          .from("projects")
          .select(
            "id, project_code, name, status, progress, contract_value, estimated_cost, city, current_phase, start_date, target_completion, project_manager_id, sales_rep_id, lead_source, opportunity_id, relationship_id",
          )
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name"),
        loadChangeOrderBudgetRows(),
        supabase.from("invoices").select("project_id, total, status"),
        supabase.from("payments").select("project_id, amount"),
      ]);
      for (const result of [projects, profiles, invoices, payments]) {
        if (result.error) throw result.error;
      }
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      return (projects.data ?? []).map((p) => {
        const budget = calcProjectBudget(p, changeOrders.data);
        const invoiced = (invoices.data ?? [])
          .filter((i) => i.project_id === p.id && i.status !== "VOID" && i.status !== "DRAFT")
          .reduce((s, i) => s + Number(i.total ?? 0), 0);
        const collected = (payments.data ?? [])
          .filter((x) => x.project_id === p.id)
          .reduce((s, x) => s + Number(x.amount ?? 0), 0);
        return {
          ...p,
          changeOrders: budget.approvedContractChange,
          currentContract: budget.currentContract,
          invoiced,
          collected,
          outstanding: invoiced - collected,
          pm: p.project_manager_id ? (names.get(p.project_manager_id) ?? null) : null,
          rep: p.sales_rep_id ? (names.get(p.sales_rep_id) ?? null) : null,
        };
      });
    },
  });
}

export function statusTone(status: string) {
  if (status === "ACTIVE") return "accent" as const;
  if (status === "COMPLETE") return "good" as const;
  if (status === "ON_HOLD" || status === "CANCELLED") return "warn" as const;
  return "muted" as const;
}

function ProjectsPage() {
  const { data: session } = useOsSession();
  const { data: projects = [], isLoading, error, refetch } = useProjects();
  const [view, setView] = useState("all");

  const filters: Record<string, (p: (typeof projects)[number]) => boolean> = {
    all: () => true,
    active: (p) => p.status === "ACTIVE",
    preconstruction: (p) => p.status === "PRECONSTRUCTION" || p.status === "SCHEDULED",
    attention: (p) => p.status === "ON_HOLD" || p.outstanding > 0,
    mine: (p) => p.project_manager_id === session?.userId || p.sales_rep_id === session?.userId,
  };
  const visible = projects.filter(filters[view] ?? filters["all"]!);
  const active = projects.filter(
    (p) => p.status === "ACTIVE" || p.status === "PRECONSTRUCTION" || p.status === "SCHEDULED",
  );

  return (
    <>
      <OsPageHeader
        eyebrow="Operations"
        title="Projects"
        subtitle="Track active work, next steps, and project progress."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsMetric label="Active projects" value={String(active.length)} accent />
        <OsMetric
          label="Contracted value"
          value={money(projects.reduce((s, p) => s + p.currentContract, 0))}
          hint="Including approved change orders"
        />
        <OsMetric label="Collected" value={money(projects.reduce((s, p) => s + p.collected, 0))} />
        <OsMetric
          label="Outstanding"
          value={money(projects.reduce((s, p) => s + p.outstanding, 0))}
        />
      </div>

      <ConstructionPortfolioCard />

      <OsFilterBar
        options={[
          { id: "all", label: "All", count: projects.length },
          { id: "active", label: "Active", count: projects.filter(filters["active"]!).length },
          {
            id: "preconstruction",
            label: "Upcoming",
            count: projects.filter(filters["preconstruction"]!).length,
          },
          {
            id: "attention",
            label: "Needs attention",
            count: projects.filter(filters["attention"]!).length,
          },
          { id: "mine", label: "My projects", count: projects.filter(filters["mine"]!).length },
        ]}
        active={view}
        onChange={setView}
      />

      {error ? (
        <OsCard>
          <p role="alert">Could not load project budgets. {error.message}</p>
          <OsActionButton action="open" onClick={() => void refetch()}>
            Retry projects
          </OsActionButton>
        </OsCard>
      ) : null}
      {isLoading ? <OsEmpty message="Loading projects…" /> : null}
      {!isLoading && !error && visible.length === 0 ? (
        <OsEmpty message="No projects in this view." />
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        {visible.map((p) => (
          <article key={p.id}>
            <OsCard className="h-full transition-colors hover:border-accent/60">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
                    {p.project_code}
                  </p>
                  <h3 className="display mt-1 text-xl leading-none text-foreground">{p.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.city ?? "—"} · {p.current_phase ?? "—"}
                  </p>
                </div>
                <OsPill label={labelize(p.status)} tone={statusTone(p.status)} />
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <span>Progress</span>
                  <span>{p.progress}%</span>
                </div>
                <OsBar value={p.progress} max={100} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Contract
                  </p>
                  <p className="text-sm text-foreground">{money(p.currentContract)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Collected
                  </p>
                  <p className="text-sm text-foreground">{money(p.collected)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Outstanding
                  </p>
                  <p
                    className={
                      p.outstanding > 0 ? "text-sm text-accent" : "text-sm text-foreground"
                    }
                  >
                    {money(p.outstanding)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Target
                  </p>
                  <p className="text-sm text-foreground">{shortDate(p.target_completion)}</p>
                </div>
              </div>

              <p className="mt-4 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                PM {p.pm ?? "Unassigned"} · Rep {p.rep ?? "Unassigned"} · Source{" "}
                {p.lead_source ?? "—"}
              </p>
              <div className="mt-5 border-t border-[var(--os-border)] pt-4">
                <OsActions>
                  <OsActionLink to="/os/projects/$id" params={{ id: p.id }}>
                    Open project
                  </OsActionLink>
                  <OsActionLink
                    to="/os/projects/$id"
                    params={{ id: p.id }}
                    search={{ view: "materials" }}
                  >
                    Manage materials
                  </OsActionLink>
                  <OsActionLink
                    to="/os/projects/$id"
                    params={{ id: p.id }}
                    search={{ view: "changes" }}
                  >
                    Change orders
                  </OsActionLink>
                  <OsEditRecordButton table="projects" id={p.id} label="Edit" />
                </OsActions>
              </div>
            </OsCard>
          </article>
        ))}
      </div>
    </>
  );
}