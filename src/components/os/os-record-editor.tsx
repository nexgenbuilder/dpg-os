import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useCanWrite } from "@/lib/os-permissions";
import { OsActionButton } from "./os-actions";
import { OsButton, OsDialog, OsInput, OsTextarea } from "./os-form";

type RecordTable =
  | "contacts"
  | "companies"
  | "leads"
  | "opportunities"
  | "projects"
  | "properties"
  | "inventory_items";
type Field = {
  key: string;
  label: string;
  required?: boolean;
  type?: "email" | "tel" | "number" | "date" | "textarea";
  max?: number;
};
const name: Field = { key: "name", label: "Name", required: true };
const contact: Field[] = [
  { key: "first_name", label: "First name", required: true },
  { key: "last_name", label: "Last name", required: true },
  { key: "email", label: "Email", type: "email" },
  { key: "phone", label: "Phone", type: "tel" },
];
const place: Field[] = [
  { key: "address", label: "Street address" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "postal_code", label: "ZIP / postal code" },
];
const notes: Field = { key: "notes", label: "Notes", type: "textarea" };
const config: Record<
  RecordTable,
  { label: string; module: "crm" | "projects" | "inventory"; fields: Field[]; keys: string[] }
> = {
  contacts: {
    label: "contact",
    module: "crm",
    fields: [...contact, { key: "role_title", label: "Role / title" }, ...place, notes],
    keys: ["os-contacts", "os-contact", "os-company"],
  },
  companies: {
    label: "company",
    module: "crm",
    fields: [
      name,
      { key: "phone", label: "Phone", type: "tel" },
      { key: "email", label: "Email", type: "email" },
      { key: "website", label: "Website" },
      ...place,
      notes,
    ],
    keys: ["os-companies", "os-company", "os-contacts"],
  },
  leads: {
    label: "lead",
    module: "crm",
    fields: [
      ...contact,
      { key: "property_address", label: "Property address" },
      { key: "city", label: "City" },
      { key: "next_action", label: "Next action" },
      { key: "project_description", label: "Project description", type: "textarea" },
      notes,
    ],
    keys: ["os-leads", "os-lead"],
  },
  opportunities: {
    label: "opportunity",
    module: "crm",
    fields: [
      name,
      { key: "property_address", label: "Property address" },
      { key: "city", label: "City" },
      { key: "expected_close_date", label: "Expected close", type: "date" },
      { key: "next_action", label: "Next action" },
      { key: "description", label: "Description", type: "textarea" },
    ],
    keys: ["os-opportunities", "os-opportunity"],
  },
  projects: {
    label: "project",
    module: "projects",
    fields: [
      name,
      { key: "current_phase", label: "Current phase" },
      { key: "start_date", label: "Start date", type: "date" },
      { key: "target_completion", label: "Target completion", type: "date" },
      { key: "progress", label: "Progress (%)", type: "number", required: true, max: 100 },
      { key: "description", label: "Description", type: "textarea" },
    ],
    keys: ["os-projects", "os-project", "os-property", "os-command-center", "os-my-work"],
  },
  properties: {
    label: "property",
    module: "crm",
    fields: [
      { key: "name", label: "Property name" },
      { key: "address", label: "Street address", required: true },
      ...place.filter((field) => field.key !== "address"),
      { key: "lot_size_sqft", label: "Lot size (sq ft)", type: "number" },
      { key: "access_notes", label: "Access notes", type: "textarea" },
      notes,
    ],
    keys: ["os-properties", "os-property", "os-estimates", "estimate"],
  },
  inventory_items: {
    label: "inventory item",
    module: "inventory",
    fields: [
      name,
      { key: "reorder_threshold", label: "Reorder threshold", type: "number", required: true },
      { key: "description", label: "Description", type: "textarea" },
    ],
    keys: ["os-inventory", "os-inventory-item"],
  },
};

/** Writes only listed descriptive fields; pricing, balances and immutable snapshots are excluded. */
export function OsEditRecordButton({
  table,
  id,
  label,
}: {
  table: RecordTable;
  id?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const { data: canWrite = false } = useCanWrite(config[table].module);
  if (!id && table !== "contacts" && table !== "companies") return null;
  return (
    <>
      <OsActionButton
        action={id ? "edit" : "add"}
        variant={id ? "ghost" : "primary"}
        disabled={!canWrite}
        onClick={() => setOpen(true)}
      >
        {label ?? `${id ? "Edit" : "Add"} ${config[table].label}`}
      </OsActionButton>
      {open ? <RecordEditor table={table} id={id} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RecordEditor({
  table,
  id,
  onClose,
}: {
  table: RecordTable;
  id: string | undefined;
  onClose: () => void;
}) {
  const { data, isPending, error } = useQuery({
    queryKey: ["os-edit-record", table, id],
    enabled: Boolean(id),
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const result = await supabase.from(table).select("*").eq("id", id!).single();
      if (result.error) throw result.error;
      return result.data;
    },
  });
  const title = `${id ? "Edit" : "Add"} ${config[table].label}`;
  if (id && (isPending || error || !data))
    return (
      <OsDialog title={title} onClose={onClose}>
        <p role={error ? "alert" : "status"} className="text-sm text-muted-foreground">
          {error ? "We couldn't load this record. Close and try again." : "Loading record…"}
        </p>
        <OsButton variant="ghost" className="mt-4" onClick={onClose}>
          Close
        </OsButton>
      </OsDialog>
    );
  return (
    <RecordForm
      table={table}
      id={id}
      record={(data ?? {}) as Record<string, unknown>}
      onClose={onClose}
    />
  );
}

function RecordForm({
  table,
  id,
  record,
  onClose,
}: {
  table: RecordTable;
  id: string | undefined;
  record: Record<string, unknown>;
  onClose: () => void;
}) {
  const settings = config[table];
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      settings.fields.map((field) => [field.key, String(record[field.key] ?? "")]),
    ),
  );
  const client = useQueryClient();
  const { data: canWrite = false } = useCanWrite(settings.module);
  const save = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to change this record.");
      const payload: Record<string, string | number | null> = {};
      for (const field of settings.fields) {
        const value = form[field.key]?.trim() ?? "";
        if (field.required && !value) throw new Error(`${field.label} is required.`);
        if (field.type === "number" && value) {
          const number = Number(value);
          if (
            !Number.isFinite(number) ||
            number < 0 ||
            (field.max !== undefined && number > field.max)
          )
            throw new Error(
              `${field.label} must be between 0 and ${field.max ?? "a valid positive number"}.`,
            );
          payload[field.key] = number;
        } else payload[field.key] = value || null;
      }
      async function updateRecord(recordId: string) {
        switch (table) {
          case "contacts":
            return supabase
              .from("contacts")
              .update(payload as TablesUpdate<"contacts">)
              .eq("id", recordId)
              .select("id")
              .single();
          case "companies":
            return supabase
              .from("companies")
              .update(payload as TablesUpdate<"companies">)
              .eq("id", recordId)
              .select("id")
              .single();
          case "leads":
            return supabase
              .from("leads")
              .update(payload as TablesUpdate<"leads">)
              .eq("id", recordId)
              .select("id")
              .single();
          case "opportunities":
            return supabase
              .from("opportunities")
              .update(payload as TablesUpdate<"opportunities">)
              .eq("id", recordId)
              .select("id")
              .single();
          case "projects":
            return supabase
              .from("projects")
              .update(payload as TablesUpdate<"projects">)
              .eq("id", recordId)
              .select("id")
              .single();
          case "properties":
            return supabase
              .from("properties")
              .update(payload as TablesUpdate<"properties">)
              .eq("id", recordId)
              .select("id")
              .single();
          case "inventory_items":
            return supabase
              .from("inventory_items")
              .update(payload as TablesUpdate<"inventory_items">)
              .eq("id", recordId)
              .select("id")
              .single();
        }
      }
      const result = id
        ? await updateRecord(id)
        : table === "contacts"
          ? await supabase
              .from("contacts")
              .insert({
                ...payload,
                first_name: String(payload["first_name"]),
                last_name: String(payload["last_name"]),
              })
              .select("id")
              .single()
          : await supabase
              .from("companies")
              .insert({ ...payload, name: String(payload["name"]), company_type: "OTHER" })
              .select("id")
              .single();
      if (result.error) throw result.error;
    },
    onSuccess: () => {
      for (const key of [
        ...settings.keys,
        "os-edit-record",
        "os-search",
        "os-properties",
        "os-property",
        "os-command-center",
        "os-estimates",
        "estimate",
        "proposal-source",
        "os-my-work",
        "os-estimator-workspace",
      ])
        client.invalidateQueries({ queryKey: [key] });
      toast.success(`${settings.label.charAt(0).toUpperCase() + settings.label.slice(1)} saved`);
      onClose();
    },
  });
  return (
    <OsDialog
      title={`${id ? "Edit" : "Add"} ${settings.label}`}
      onClose={() => {
        if (!save.isPending) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <fieldset disabled={save.isPending} className="grid gap-4 sm:grid-cols-2">
          {settings.fields.map((field) => (
            <div key={field.key} className={field.type === "textarea" ? "sm:col-span-2" : ""}>
              {field.type === "textarea" ? (
                <OsTextarea
                  label={field.label}
                  value={form[field.key] ?? ""}
                  onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
                />
              ) : (
                <OsInput
                  label={field.label}
                  required={Boolean(field.required)}
                  type={field.type ?? "text"}
                  min={field.type === "number" ? 0 : undefined}
                  max={field.max}
                  step={field.type === "number" ? "any" : undefined}
                  value={form[field.key] ?? ""}
                  onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
                />
              )}
            </div>
          ))}
        </fieldset>
        {save.error ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {save.error.message}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <OsButton type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </OsButton>
          <OsButton type="submit" disabled={!canWrite || save.isPending}>
            {save.isPending ? "Saving…" : `Save ${settings.label}`}
          </OsButton>
        </div>
      </form>
    </OsDialog>
  );
}
