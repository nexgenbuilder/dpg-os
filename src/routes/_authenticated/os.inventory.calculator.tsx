import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { money, OsCard, OsEmpty, OsPageHeader, OsPill, OsSectionTitle } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/inventory/calculator")({
  head: () => ({ meta: [{ title: "Material calculator — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: CalculatorPage,
});

function CalculatorPage() {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const [assemblyId, setAssemblyId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [quantity, setQuantity] = useState(2400);
  const [saved, setSaved] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["os-calculator"],
    queryFn: async () => {
      const [assemblies, materials, items, projects] = await Promise.all([
        supabase.from("assemblies").select("*").order("name"),
        supabase.from("assembly_materials").select("*").order("sort_order"),
        supabase.from("inventory_items").select("id, sku, name, unit, quantity_on_hand, quantity_allocated, average_unit_cost"),
        supabase.from("projects").select("id, project_code, name, status").order("created_at", { ascending: false }),
      ]);
      return {
        assemblies: assemblies.data ?? [],
        materials: materials.data ?? [],
        items: items.data ?? [],
        projects: projects.data ?? [],
      };
    },
  });

  const assembly = (data?.assemblies ?? []).find((a) => a.id === assemblyId) ?? data?.assemblies?.[0];
  const lines = (data?.materials ?? [])
    .filter((m) => m.assembly_id === assembly?.id)
    .map((m) => {
      const item = (data?.items ?? []).find((i) => i.id === m.item_id);
      const required = Number(m.quantity_per_unit) * quantity * (1 + Number(m.waste_factor ?? 0));
      const available = item ? Number(item.quantity_on_hand ?? 0) - Number(item.quantity_allocated ?? 0) : 0;
      const allocate = Math.min(required, Math.max(0, available));
      return {
        id: m.id,
        itemId: m.item_id,
        name: m.material_name,
        unit: m.unit,
        waste: Number(m.waste_factor ?? 0),
        required: Math.ceil(required),
        available,
        allocate: Math.floor(allocate),
        shortage: Math.max(0, Math.ceil(required) - Math.max(0, available)),
        cost: item ? Math.ceil(required) * Number(item.average_unit_cost ?? 0) : 0,
      };
    });

  const apply = useMutation({
    mutationFn: async () => {
      if (!assembly || !projectId) throw new Error("Pick a project first");
      for (const line of lines) {
        await supabase.from("project_material_requirements").insert({
          project_id: projectId,
          item_id: line.itemId,
          assembly_id: assembly.id,
          material_name: line.name,
          unit: line.unit,
          quantity_required: line.required,
          notes: `Calculated from ${assembly.name} at ${quantity.toLocaleString()} ${assembly.measurement_unit}`,
        });
        if (line.itemId && line.allocate > 0) {
          const { data: existing } = await supabase
            .from("project_inventory_allocations")
            .select("id, quantity_allocated")
            .eq("project_id", projectId)
            .eq("item_id", line.itemId)
            .maybeSingle();
          if (existing) {
            await supabase
              .from("project_inventory_allocations")
              .update({ quantity_allocated: Number(existing.quantity_allocated) + line.allocate })
              .eq("id", existing.id);
          } else {
            await supabase.from("project_inventory_allocations").insert({
              project_id: projectId,
              item_id: line.itemId,
              quantity_allocated: line.allocate,
              allocated_by: session?.userId ?? null,
            });
          }
          await supabase.from("inventory_transactions").insert({
            item_id: line.itemId,
            txn_type: "ALLOCATE",
            quantity: line.allocate,
            project_id: projectId,
            performed_by: session?.userId ?? null,
            reason: "Material calculator allocation",
          });
          const item = (data?.items ?? []).find((i) => i.id === line.itemId);
          if (item) {
            await supabase
              .from("inventory_items")
              .update({ quantity_allocated: Number(item.quantity_allocated ?? 0) + line.allocate })
              .eq("id", line.itemId);
          }
        }
      }
      await supabase.from("activities").insert({
        related_type: "project",
        related_id: projectId,
        activity_type: "MATERIALS_CALCULATED",
        title: `Material requirements calculated from ${assembly.name}`,
        body: `${quantity.toLocaleString()} ${assembly.measurement_unit}. Available stock allocated; shortages flagged.`,
        actor_id: session?.userId ?? null,
      });
    },
    onSuccess: () => {
      setSaved("Requirements created, available stock allocated and every movement written to the ledger.");
      void qc.invalidateQueries({ queryKey: ["os-inventory"] });
      void qc.invalidateQueries({ queryKey: ["os-project", projectId] });
    },
  });

  if (isLoading) return <OsEmpty message="Loading assemblies…" />;

  const totalShortage = lines.filter((l) => l.shortage > 0);

  return (
    <>
      <OsPageHeader
        eyebrow="Inventory"
        title="Material calculator"
        subtitle="Enter the measured quantity and the assembly returns required, available, allocated and short."
      />

      <OsCard className="mb-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Assembly
            </p>
            <select
              value={assembly?.id ?? ""}
              onChange={(e) => setAssemblyId(e.target.value)}
              className="w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm text-foreground"
            >
              {(data?.assemblies ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Quantity ({assembly?.measurement_unit ?? "unit"})
            </p>
            <input
              type="number"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Project
            </p>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm text-foreground"
            >
              <option value="">Calculate only</option>
              {(data?.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} · {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </OsCard>

      <OsCard className="p-0">
        <div className="px-5 pt-5">
          <OsSectionTitle>{assembly?.name ?? "Assembly"} requirements</OsSectionTitle>
        </div>
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              <th className="px-5 py-3">Material</th>
              <th className="px-5 py-3 text-right">Waste</th>
              <th className="px-5 py-3 text-right">Required</th>
              <th className="px-5 py-3 text-right">Available</th>
              <th className="px-5 py-3 text-right">Would allocate</th>
              <th className="px-5 py-3 text-right">Shortage</th>
              <th className="px-5 py-3 text-right">Est. cost</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-b border-[var(--os-border)] last:border-0">
                <td className="px-5 py-3 text-foreground">
                  {l.name} <span className="text-xs text-muted-foreground">{l.unit}</span>
                </td>
                <td className="px-5 py-3 text-right text-muted-foreground">{Math.round(l.waste * 100)}%</td>
                <td className="px-5 py-3 text-right text-foreground">{l.required.toLocaleString()}</td>
                <td className="px-5 py-3 text-right text-muted-foreground">{l.available.toLocaleString()}</td>
                <td className="px-5 py-3 text-right text-muted-foreground">{l.allocate.toLocaleString()}</td>
                <td className={`px-5 py-3 text-right ${l.shortage > 0 ? "text-accent" : "text-muted-foreground"}`}>
                  {l.shortage.toLocaleString()}
                </td>
                <td className="px-5 py-3 text-right text-muted-foreground">{money(l.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {lines.length === 0 ? <OsEmpty message="This assembly has no materials yet." /> : null}
      </OsCard>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {totalShortage.length > 0 ? (
            <OsPill label={`${totalShortage.length} shortage${totalShortage.length > 1 ? "s" : ""}`} tone="warn" />
          ) : (
            <OsPill label="Fully covered by stock" tone="good" />
          )}
          <span className="text-xs text-muted-foreground">
            Estimated material cost {money(lines.reduce((s, l) => s + l.cost, 0))}
          </span>
        </div>
        <button
          disabled={!projectId || apply.isPending}
          onClick={() => apply.mutate()}
          className="rounded-sm bg-accent px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground disabled:opacity-50"
        >
          {apply.isPending ? "Applying…" : "Create requirements & allocate"}
        </button>
      </div>
      {saved ? <p className="mt-3 text-sm text-accent">{saved}</p> : null}
      {apply.isError ? (
        <p className="mt-3 text-sm text-destructive">Could not apply: {(apply.error as Error).message}</p>
      ) : null}
    </>
  );
}
