import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  labelize,
  money,
  OsCard,
  OsEmpty,
  OsField,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/inventory/$id")({
  head: () => ({
    meta: [{ title: "Inventory item — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: ItemDetail,
});

function ItemDetail() {
  const { id } = Route.useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["os-inventory-item", id],
    queryFn: async () => {
      const [item, txns, allocations, projects, profiles, locations, suppliers] = await Promise.all(
        [
          supabase.from("inventory_items").select("*").eq("id", id).maybeSingle(),
          supabase
            .from("inventory_transactions")
            .select("*")
            .eq("item_id", id)
            .order("created_at", { ascending: false }),
          supabase.from("project_inventory_allocations").select("*").eq("item_id", id),
          supabase.from("projects").select("id, project_code, name"),
          supabase.from("profiles").select("id, full_name"),
          supabase.from("inventory_locations").select("id, name"),
          supabase.from("suppliers").select("id, name, phone, email"),
        ],
      );
      const projMap = new Map((projects.data ?? []).map((p) => [p.id, p]));
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      const locs = new Map((locations.data ?? []).map((l) => [l.id, l.name]));
      const sup = (suppliers.data ?? []).find((s) => s.id === item.data?.supplier_id) ?? null;
      return {
        item: item.data,
        txns: txns.data ?? [],
        allocations: allocations.data ?? [],
        projMap,
        names,
        locationName: item.data?.location_id ? (locs.get(item.data.location_id) ?? null) : null,
        supplier: sup,
      };
    },
  });

  if (isLoading) return <OsEmpty message="Loading item…" />;
  const item = data?.item;
  if (!item) return <OsEmpty message="Item not found." />;

  const available = Number(item.quantity_on_hand ?? 0) - Number(item.quantity_allocated ?? 0);
  const low = available <= Number(item.reorder_threshold ?? 0);

  return (
    <>
      <Link
        to="/os/inventory"
        className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All inventory
      </Link>

      <OsPageHeader
        eyebrow={`${item.sku} · ${item.category}`}
        title={item.name}
        subtitle={item.description ?? ""}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OsEditRecordButton table="inventory_items" id={item.id} />
            <OsPill label={low ? "Reorder" : "In stock"} tone={low ? "warn" : "good"} />
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <OsCard className="p-4">
          <OsField
            label="On hand"
            value={`${Number(item.quantity_on_hand).toLocaleString()} ${item.unit}`}
          />
        </OsCard>
        <OsCard className="p-4">
          <OsField label="Allocated" value={Number(item.quantity_allocated).toLocaleString()} />
        </OsCard>
        <OsCard className="p-4">
          <OsField label="Available" value={available.toLocaleString()} />
        </OsCard>
        <OsCard className="p-4">
          <OsField label="On order" value={Number(item.quantity_on_order).toLocaleString()} />
        </OsCard>
        <OsCard className="p-4">
          <OsField
            label="Stock value"
            value={money(Number(item.quantity_on_hand ?? 0) * Number(item.average_unit_cost ?? 0))}
          />
        </OsCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <OsCard className="lg:col-span-2 p-0">
          <div className="px-5 pt-5">
            <OsSectionTitle>Transaction history</OsSectionTitle>
            <p className="mb-3 text-xs text-muted-foreground">
              Balances are never edited directly — every movement is an appended, attributable
              transaction.
            </p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3 text-right">Qty</th>
                <th className="px-5 py-3">Project</th>
                <th className="px-5 py-3">By</th>
                <th className="px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {(data?.txns ?? []).map((t) => (
                <tr key={t.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-5 py-3">
                    <OsPill
                      label={labelize(t.txn_type)}
                      tone={t.txn_type === "ADJUSTMENT" ? "warn" : "muted"}
                    />
                  </td>
                  <td className="px-5 py-3 text-right text-foreground">
                    {Number(t.quantity).toLocaleString()}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {t.project_id ? (data?.projMap.get(t.project_id)?.name ?? "—") : "—"}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {t.performed_by ? (data?.names.get(t.performed_by) ?? "—") : "—"}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{shortDate(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(data?.txns ?? []).length === 0 ? <OsEmpty message="No transactions recorded." /> : null}
        </OsCard>

        <div className="space-y-4">
          <OsCard>
            <OsSectionTitle>Details</OsSectionTitle>
            <div className="space-y-3">
              <OsField label="Unit" value={item.unit} />
              <OsField
                label="Average unit cost"
                value={money(Number(item.average_unit_cost ?? 0))}
              />
              <OsField
                label="Reorder threshold"
                value={Number(item.reorder_threshold).toLocaleString()}
              />
              <OsField label="Location" value={data?.locationName ?? "—"} />
              <OsField label="Supplier" value={data?.supplier?.name ?? "—"} />
            </div>
          </OsCard>
          <OsCard>
            <OsSectionTitle>Projects using this item</OsSectionTitle>
            {(data?.allocations ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Not allocated to any project.</p>
            ) : (
              <ul className="space-y-3">
                {(data?.allocations ?? []).map((a) => {
                  const proj = data?.projMap.get(a.project_id);
                  return (
                    <li
                      key={a.id}
                      className="border-b border-[var(--os-border)] pb-2 last:border-0"
                    >
                      {proj ? (
                        <Link
                          to="/os/projects/$id"
                          params={{ id: proj.id }}
                          className="text-sm text-foreground hover:text-accent"
                        >
                          {proj.name}
                        </Link>
                      ) : (
                        <span className="text-sm text-foreground">Project</span>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {Number(a.quantity_allocated).toLocaleString()} allocated ·{" "}
                        {Number(a.quantity_consumed).toLocaleString()} consumed
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </OsCard>
        </div>
      </div>
    </>
  );
}
