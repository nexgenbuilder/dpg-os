import { OsTable } from "@/components/os/os-form";
import { OsActions, OsActionLink } from "@/components/os/os-actions";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  money,
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsMetric,
  OsPageHeader,
  OsPill,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/inventory/")({
  head: () => ({ meta: [{ title: "Inventory — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: InventoryPage,
});

export function useInventory() {
  return useQuery({
    queryKey: ["os-inventory"],
    queryFn: async () => {
      const [items, locations, suppliers] = await Promise.all([
        supabase.from("inventory_items").select("*").order("name"),
        supabase.from("inventory_locations").select("id, name"),
        supabase.from("suppliers").select("id, name"),
      ]);
      const locs = new Map((locations.data ?? []).map((l) => [l.id, l.name]));
      const sups = new Map((suppliers.data ?? []).map((s) => [s.id, s.name]));
      return (items.data ?? []).map((i) => ({
        ...i,
        available: Number(i.quantity_on_hand ?? 0) - Number(i.quantity_allocated ?? 0),
        value: Number(i.quantity_on_hand ?? 0) * Number(i.average_unit_cost ?? 0),
        locationName: i.location_id ? (locs.get(i.location_id) ?? null) : null,
        supplierName: i.supplier_id ? (sups.get(i.supplier_id) ?? null) : null,
      }));
    },
  });
}

function InventoryPage() {
  const { data: items = [], isLoading } = useInventory();
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");

  const categories = Array.from(new Set(items.map((i) => i.category))).sort();
  const lowStock = items.filter((i) => i.available <= Number(i.reorder_threshold ?? 0));
  const visible = items
    .filter((i) =>
      category === "all"
        ? true
        : category === "low"
          ? lowStock.includes(i)
          : i.category === category,
    )
    .filter((i) =>
      search.length < 2 ? true : `${i.name} ${i.sku}`.toLowerCase().includes(search.toLowerCase()),
    );

  return (
    <>
      <OsPageHeader
        eyebrow="Operations"
        title="Inventory"
        subtitle="Stock, allocations and value — every balance derived from recorded transactions."
        actions={
          <Link
            to="/os/inventory/calculator"
            className="rounded-sm bg-accent px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground"
          >
            Material calculator →
          </Link>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsMetric label="Items tracked" value={String(items.length)} />
        <OsMetric
          label="Inventory value"
          value={money(items.reduce((s, i) => s + i.value, 0))}
          accent
        />
        <OsMetric
          label="Allocated to projects"
          value={money(
            items.reduce(
              (s, i) => s + Number(i.quantity_allocated ?? 0) * Number(i.average_unit_cost ?? 0),
              0,
            ),
          )}
        />
        <OsMetric label="At or below reorder" value={String(lowStock.length)} />
      </div>

      <div className="mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or SKU…"
          className="w-full max-w-sm rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />
      </div>

      <OsFilterBar
        options={[
          { id: "all", label: "All", count: items.length },
          { id: "low", label: "Low stock", count: lowStock.length },
          ...categories.map((c) => ({
            id: c,
            label: c,
            count: items.filter((i) => i.category === c).length,
          })),
        ]}
        active={category}
        onChange={setCategory}
      />

      {isLoading ? <OsEmpty message="Loading inventory…" /> : null}

      <OsCard className="overflow-x-auto p-0">
        <OsTable
          head={[
            "Item",
            "Category",
            "On hand",
            "Allocated",
            "Available",
            "Value",
            "Status",
            "Actions",
          ]}
        >
          {visible.map((i) => {
            const low = i.available <= Number(i.reorder_threshold ?? 0);
            return (
              <tr key={i.id} className="border-b border-[var(--os-border)] last:border-0">
                <td className="px-4 py-3">
                  <Link
                    to="/os/inventory/$id"
                    params={{ id: i.id }}
                    className="font-medium text-foreground hover:text-accent"
                  >
                    {i.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {i.sku} · {i.locationName ?? "No location"}
                  </p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{i.category}</td>
                <td className="px-4 py-3 text-right text-foreground">
                  {Number(i.quantity_on_hand).toLocaleString()} {i.unit}
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">
                  {Number(i.quantity_allocated).toLocaleString()}
                </td>
                <td className={`px-4 py-3 text-right ${low ? "text-accent" : "text-foreground"}`}>
                  {i.available.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">{money(i.value)}</td>
                <td className="px-4 py-3">
                  <OsPill label={low ? "Reorder" : "In stock"} tone={low ? "warn" : "good"} />
                </td>
                <td className="os-actions-cell">
                  <OsActions>
                    <OsActionLink to="/os/inventory/$id" params={{ id: i.id }}>
                      Open item
                    </OsActionLink>
                    <OsEditRecordButton table="inventory_items" id={i.id} label="Edit" />
                  </OsActions>
                </td>
              </tr>
            );
          })}
        </OsTable>
        {!isLoading && visible.length === 0 ? <OsEmpty message="No items in this view." /> : null}
      </OsCard>
    </>
  );
}
