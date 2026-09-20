import { OsActionButton, OsActionLink } from "@/components/os/os-actions";
import { OsFinancialRecordButton } from "@/components/os/os-financial-record";
import { OsTable } from "@/components/os/os-form";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  labelize,
  money,
  OsBar,
  OsCard,
  OsEmpty,
  OsField,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  shortDate,
} from "@/components/os/os-ui";
import { statusTone } from "./os.projects.index";

export const Route = createFileRoute("/_authenticated/os/projects/$id")({
  head: () => ({ meta: [{ title: "Project — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: ProjectDetail,
});

function ProjectDetail() {
  const { id } = Route.useParams();
  const [tab, setTab] = useState("overview");

  const { data, isLoading } = useQuery({
    queryKey: ["os-project", id],
    queryFn: async () => {
      const [
        project,
        scopes,
        changeOrders,
        milestones,
        invoices,
        payments,
        expenses,
        tasks,
        activities,
        requirements,
        allocations,
        profiles,
        items,
      ] = await Promise.all([
        supabase.from("projects").select("*").eq("id", id).maybeSingle(),
        supabase.from("project_scopes").select("*").eq("project_id", id).order("sort_order"),
        supabase.from("change_orders").select("*").eq("project_id", id).order("created_at"),
        supabase.from("project_milestones").select("*").eq("project_id", id).order("sort_order"),
        supabase.from("invoices").select("*").eq("project_id", id).order("issue_date"),
        supabase.from("payments").select("*").eq("project_id", id).order("payment_date"),
        supabase.from("expenses").select("*").eq("project_id", id).order("expense_date"),
        supabase
          .from("tasks")
          .select("*")
          .eq("related_type", "project")
          .eq("related_id", id)
          .order("due_at"),
        supabase
          .from("activities")
          .select("*")
          .eq("related_type", "project")
          .eq("related_id", id)
          .order("created_at", { ascending: false }),
        supabase.from("project_material_requirements").select("*").eq("project_id", id),
        supabase.from("project_inventory_allocations").select("*").eq("project_id", id),
        supabase.from("profiles").select("id, full_name"),
        supabase
          .from("inventory_items")
          .select("id, sku, name, unit, quantity_on_hand, quantity_allocated"),
      ]);
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      const itemMap = new Map((items.data ?? []).map((i) => [i.id, i]));
      const record = project.data;
      let contactName: string | null = null;
      let companyName: string | null = null;
      if (record?.contact_id) {
        const { data: c } = await supabase
          .from("contacts")
          .select("first_name, last_name, email, phone")
          .eq("id", record.contact_id)
          .maybeSingle();
        contactName = c ? `${c.first_name} ${c.last_name}` : null;
      }
      if (record?.company_id) {
        const { data: c } = await supabase
          .from("companies")
          .select("name")
          .eq("id", record.company_id)
          .maybeSingle();
        companyName = c?.name ?? null;
      }
      return {
        record,
        scopes: scopes.data ?? [],
        changeOrders: changeOrders.data ?? [],
        milestones: milestones.data ?? [],
        invoices: invoices.data ?? [],
        payments: payments.data ?? [],
        expenses: expenses.data ?? [],
        tasks: tasks.data ?? [],
        activities: activities.data ?? [],
        requirements: requirements.data ?? [],
        allocations: allocations.data ?? [],
        itemMap,
        pm: record?.project_manager_id ? (names.get(record.project_manager_id) ?? null) : null,
        rep: record?.sales_rep_id ? (names.get(record.sales_rep_id) ?? null) : null,
        contactName,
        companyName,
      };
    },
  });

  if (isLoading) return <OsEmpty message="Loading project…" />;
  const p = data?.record;
  if (!p) return <OsEmpty message="Project not found." />;

  const approvedCo = (data?.changeOrders ?? [])
    .filter((c) => c.status === "APPROVED")
    .reduce((s, c) => s + Number(c.amount ?? 0), 0);
  const currentContract = Number(p.contract_value ?? 0) + approvedCo;
  const invoiced = (data?.invoices ?? [])
    .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
    .reduce((s, i) => s + Number(i.total ?? 0), 0);
  const collected = (data?.payments ?? []).reduce((s, x) => s + Number(x.amount ?? 0), 0);
  const actualCost = (data?.expenses ?? []).reduce((s, x) => s + Number(x.amount ?? 0), 0);
  const projectedProfit = currentContract - Math.max(Number(p.estimated_cost ?? 0), actualCost);
  const margin = currentContract > 0 ? Math.round((projectedProfit / currentContract) * 100) : 0;
  const openTasks = (data?.tasks ?? []).filter((t) => t.status !== "COMPLETED");
  const nextMilestone = (data?.milestones ?? []).find((m) => !m.completed_at);

  const materialRows = (data?.requirements ?? []).map((r) => {
    const alloc = (data?.allocations ?? []).find((a) => a.item_id === r.item_id);
    const item = r.item_id ? data?.itemMap.get(r.item_id) : undefined;
    const allocated = Number(alloc?.quantity_allocated ?? 0);
    const available = item
      ? Number(item.quantity_on_hand ?? 0) - Number(item.quantity_allocated ?? 0)
      : 0;
    const shortage = Math.max(0, Number(r.quantity_required ?? 0) - allocated);
    return {
      id: r.id,
      name: r.material_name,
      unit: r.unit,
      required: Number(r.quantity_required ?? 0),
      available,
      allocated,
      consumed: Number(alloc?.quantity_consumed ?? 0),
      shortage,
    };
  });

  return (
    <>
      <Link
        to="/os/projects"
        className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All projects
      </Link>

      <OsPageHeader
        eyebrow={`${p.project_code} · ${p.lead_source ?? "Direct"}`}
        title={p.name}
        subtitle={[data?.companyName, data?.contactName, p.city].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OsEditRecordButton table="projects" id={p.id} />
            <OsPill label={labelize(p.status)} tone={statusTone(p.status)} />
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Progress
          </p>
          <p className="display mt-2 text-2xl leading-none text-accent">{p.progress}%</p>
          <div className="mt-3">
            <OsBar value={Number(p.progress ?? 0)} max={100} />
          </div>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Current contract
          </p>
          <p className="display mt-2 text-2xl leading-none text-foreground">
            {money(currentContract)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {money(Number(p.contract_value ?? 0))} original + {money(approvedCo)} change orders
          </p>
          <OsActionButton action="open" className="mt-3" onClick={() => setTab("financials")}>
            View contract details
          </OsActionButton>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Collected
          </p>
          <p className="display mt-2 text-2xl leading-none text-foreground">{money(collected)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {money(invoiced - collected)} outstanding
          </p>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Projected gross profit
          </p>
          <p className="display mt-2 text-2xl leading-none text-foreground">
            {money(projectedProfit)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{margin}% margin</p>
        </OsCard>
      </div>

      <OsTabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "scope", label: "Scope" },
          { id: "materials", label: "Materials" },
          { id: "financials", label: "Financials" },
          { id: "tasks", label: "Tasks" },
          { id: "timeline", label: "Timeline" },
          { id: "client", label: "Client" },
          { id: "activity", label: "Activity" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <OsCard className="lg:col-span-2">
            <OsSectionTitle>Project summary</OsSectionTitle>
            <p className="text-sm text-foreground">{p.description ?? "No description recorded."}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <OsField label="Current phase" value={p.current_phase ?? "—"} />
              <OsField label="Next milestone" value={nextMilestone?.name ?? "—"} />
              <OsField label="Open tasks" value={String(openTasks.length)} />
              <OsField label="Start" value={shortDate(p.start_date)} />
              <OsField label="Target completion" value={shortDate(p.target_completion)} />
              <OsField label="Actual completion" value={shortDate(p.actual_completion)} />
            </div>
            {p.ai_summary ? (
              <div className="mt-5 border-t border-[var(--os-border)] pt-4">
                <OsSectionTitle>DPG intelligence</OsSectionTitle>
                <p className="text-sm text-foreground">{p.ai_summary}</p>
              </div>
            ) : null}
          </OsCard>
          <div className="space-y-4">
            <OsCard>
              <OsSectionTitle>Team & attribution</OsSectionTitle>
              <div className="space-y-3">
                <OsField label="Project manager" value={data?.pm ?? "Unassigned"} />
                <OsField label="Sales rep" value={data?.rep ?? "Unassigned"} />
                <OsField label="Lead source" value={p.lead_source ?? "—"} />
                <OsField
                  label="Originating opportunity"
                  value={
                    p.opportunity_id ? (
                      <OsActionLink
                        to="/os/opportunities/$id"
                        params={{ id: p.opportunity_id }}
                        className="text-accent hover:underline"
                      >
                        Open opportunity
                      </OsActionLink>
                    ) : (
                      "Created manually"
                    )
                  }
                />
              </div>
            </OsCard>
            {materialRows.some((m) => m.shortage > 0) ? (
              <OsCard className="border-accent/50">
                <OsSectionTitle>Material status</OsSectionTitle>
                {materialRows
                  .filter((m) => m.shortage > 0)
                  .map((m) => (
                    <p key={m.id} className="text-sm text-foreground">
                      {m.name}:{" "}
                      <span className="text-accent">
                        {m.shortage.toLocaleString()} {m.unit} short
                      </span>
                    </p>
                  ))}
              </OsCard>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "scope" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {(data?.scopes ?? []).map((s) => {
            const fields = (s.fields ?? {}) as Record<string, unknown>;
            return (
              <OsCard key={s.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
                      {labelize(s.project_type)}
                    </p>
                    <h3 className="display mt-1 text-lg leading-none text-foreground">{s.label}</h3>
                  </div>
                  <p className="display text-lg text-foreground">{money(Number(s.value ?? 0))}</p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {Object.entries(fields).map(([k, v]) => (
                    <OsField key={k} label={labelize(k)} value={String(v)} />
                  ))}
                </div>
                {s.notes ? <p className="mt-4 text-xs text-muted-foreground">{s.notes}</p> : null}
              </OsCard>
            );
          })}
          {(data?.scopes ?? []).length === 0 ? <OsEmpty message="No scope recorded yet." /> : null}
        </div>
      ) : null}

      {tab === "materials" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable
            head={["Material", "Required", "Available", "Allocated", "Consumed", "Shortage"]}
          >
            {materialRows.map((m) => (
              <tr key={m.id} className="border-b border-[var(--os-border)] last:border-0">
                <td className="px-4 py-3 text-foreground">
                  {m.name}
                  <span className="ml-2 text-xs text-muted-foreground">{m.unit}</span>
                </td>
                <td className="px-4 py-3 text-right text-foreground">
                  {m.required.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">
                  {m.available.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">
                  {m.allocated.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">
                  {m.consumed.toLocaleString()}
                </td>
                <td
                  className={`px-4 py-3 text-right ${m.shortage > 0 ? "text-accent" : "text-muted-foreground"}`}
                >
                  {m.shortage.toLocaleString()}
                </td>
              </tr>
            ))}
          </OsTable>
          {materialRows.length === 0 ? (
            <OsEmpty message="No material requirements calculated yet." />
          ) : null}
        </OsCard>
      ) : null}

      {tab === "financials" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <OsCard className="p-4">
              <OsField label="Original contract" value={money(Number(p.contract_value ?? 0))} />
            </OsCard>
            <OsCard className="p-4">
              <OsField label="Change orders" value={money(approvedCo)} />
            </OsCard>
            <OsCard className="p-4">
              <OsField label="Invoiced" value={money(invoiced)} />
            </OsCard>
            <OsCard className="p-4">
              <OsField label="Actual cost to date" value={money(actualCost)} />
            </OsCard>
          </div>
          <OsCard className="p-0">
            <div className="px-4 pt-4">
              <OsSectionTitle>Invoices</OsSectionTitle>
            </div>
            <OsTable head={["Invoice", "Milestone", "Due", "Status", "Total", "Actions"]}>
              {(data?.invoices ?? []).map((i) => (
                <tr key={i.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-4 py-3 text-foreground">{i.invoice_number}</td>
                  <td className="px-4 py-3 text-muted-foreground">{i.milestone ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{shortDate(i.due_date)}</td>
                  <td className="px-4 py-3">
                    <OsPill
                      label={labelize(i.status)}
                      tone={
                        i.status === "PAID" ? "good" : i.status === "OVERDUE" ? "warn" : "muted"
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-right text-foreground">
                    {money(Number(i.total ?? 0))}
                  </td>
                  <td>
                    <OsFinancialRecordButton kind="invoices" id={i.id} />
                  </td>
                </tr>
              ))}
            </OsTable>
            {(data?.invoices ?? []).length === 0 ? <OsEmpty message="No invoices issued." /> : null}
          </OsCard>
          <OsCard>
            <OsSectionTitle>Expenses</OsSectionTitle>
            <ul className="space-y-2">
              {(data?.expenses ?? []).map((e) => (
                <li
                  key={e.id}
                  className="flex justify-between border-b border-[var(--os-border)] pb-2 text-sm last:border-0"
                >
                  <span className="text-foreground">
                    {e.vendor} <span className="text-muted-foreground">· {e.category}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {shortDate(e.expense_date)} · {money(Number(e.amount ?? 0))}
                  </span>
                </li>
              ))}
            </ul>
            {(data?.expenses ?? []).length === 0 ? (
              <OsEmpty message="No expenses recorded." />
            ) : null}
          </OsCard>
        </div>
      ) : null}

      {tab === "tasks" ? (
        <OsCard>
          {(data?.tasks ?? []).length === 0 ? (
            <OsEmpty message="No tasks on this project." />
          ) : (
            <ul className="space-y-3">
              {(data?.tasks ?? []).map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-3 last:border-0"
                >
                  <div>
                    <p className="text-sm text-foreground">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {labelize(t.task_type)} · due {shortDate(t.due_at)}
                    </p>
                  </div>
                  <OsPill
                    label={labelize(t.status)}
                    tone={t.status === "COMPLETED" ? "good" : "muted"}
                  />
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "timeline" ? (
        <OsCard>
          <ul className="space-y-4">
            {(data?.milestones ?? []).map((m) => (
              <li key={m.id} className="flex items-start gap-4 border-l-2 border-accent/50 pl-4">
                <div>
                  <p className="text-sm text-foreground">{m.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Due {shortDate(m.due_date)}
                    {m.completed_at ? ` · completed ${shortDate(m.completed_at)}` : ""}
                  </p>
                </div>
                {m.completed_at ? <OsPill label="Complete" tone="good" /> : <OsPill label="Open" />}
              </li>
            ))}
          </ul>
          {(data?.milestones ?? []).length === 0 ? (
            <OsEmpty message="No milestones scheduled." />
          ) : null}
        </OsCard>
      ) : null}

      {tab === "client" ? (
        <OsCard>
          <OsSectionTitle>Client</OsSectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <OsField
              label="Contact"
              value={
                p.contact_id ? (
                  <OsActionLink
                    to="/os/contacts/$id"
                    params={{ id: p.contact_id }}
                    className="text-accent hover:underline"
                  >
                    Open contact · {data?.contactName}
                  </OsActionLink>
                ) : (
                  "—"
                )
              }
            />
            <OsField
              label="Company"
              value={
                p.company_id ? (
                  <OsActionLink
                    to="/os/companies/$id"
                    params={{ id: p.company_id }}
                    className="text-accent hover:underline"
                  >
                    Open company · {data?.companyName}
                  </OsActionLink>
                ) : (
                  "—"
                )
              }
            />
            <OsField label="Property address" value={p.property_address ?? "—"} />
            <OsField label="City" value={p.city ?? "—"} />
          </div>
        </OsCard>
      ) : null}

      {tab === "activity" ? (
        <OsCard>
          {(data?.activities ?? []).length === 0 ? (
            <OsEmpty message="No activity recorded yet." />
          ) : (
            <ul className="space-y-4">
              {(data?.activities ?? []).map((a) => (
                <li key={a.id} className="border-l-2 border-accent/50 pl-4">
                  <p className="text-sm text-foreground">{a.title}</p>
                  {a.body ? <p className="mt-1 text-xs text-muted-foreground">{a.body}</p> : null}
                  <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {shortDate(a.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}
    </>
  );
}
