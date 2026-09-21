import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCanWrite } from "@/lib/os-permissions";
import { useOsSession } from "@/lib/os-session";
import {
  materialProgress,
  projectMaterialSummary,
  validateMaterialProgress,
  type ProjectMaterial,
} from "@/lib/project-materials";
import { OsActionButton, OsActionLink, OsActions, OsConfirmAction } from "./os-actions";
import { OsButton, OsDialog, OsInput, OsSelect, OsTable, OsTextarea } from "./os-form";
import { labelize, OsCard, OsEmpty, OsField, OsMetric, OsPill } from "./os-ui";

const dollars = (n: number | null) =>
  n === null
    ? "Rate not recorded"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const quantity = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });

export function ProjectMaterials({
  projectId,
  status,
  rows,
  hasBudget,
}: {
  projectId: string;
  status: string;
  rows: ProjectMaterial[];
  hasBudget: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("active");
  const [editing, setEditing] = useState<ProjectMaterial | null>(null);
  const [adding, setAdding] = useState(false);
  const [archiving, setArchiving] = useState<ProjectMaterial | null>(null);
  const { data: canWrite = false } = useCanWrite("projects");
  const closed = ["COMPLETE", "CANCELLED"].includes(status);
  const editable = canWrite && !closed;
  const client = useQueryClient();
  const summary = projectMaterialSummary(rows);
  const shown = rows.filter(
    (r) =>
      (filter === "history"
        ? !!r.reconciled_to_id
        : !r.reconciled_to_id && (filter === "archived" ? r.is_archived : !r.is_archived)) &&
      (filter !== "needs" || materialProgress(r).remaining > 0) &&
      `${r.name} ${r.scope_name ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const refresh = () => {
    for (const key of ["os-project", "os-reports", "os-command-center"])
      void client.invalidateQueries({ queryKey: [key] });
  };
  const archive = useMutation({
    mutationFn: async (row: ProjectMaterial) => {
      const result = await supabase
        .from("project_materials")
        .update({ is_archived: !row.is_archived })
        .eq("id", row.id)
        .eq("revision", row.revision)
        .select("id")
        .single();
      if (result.error)
        throw new Error(
          result.error.code === "PGRST116"
            ? "This material changed. Refresh the project and try again."
            : result.error.message,
        );
    },
    onSuccess: () => {
      setArchiving(null);
      refresh();
    },
  });
  return (
    <div className="space-y-5">
      <OsCard>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold">Materials for this project</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Planned includes waste. Allocated is the total set aside for this job, including what
              has already been used. Each quantity keeps its own unit.
            </p>
            {closed ? (
              <p className="mt-2 text-sm text-accent">
                This project is closed. Reopen it to update current material progress.
              </p>
            ) : null}
          </div>
          <OsActions>
            {editable ? (
              <OsActionButton action="add" variant="primary" onClick={() => setAdding(true)}>
                Add project material
              </OsActionButton>
            ) : null}
            <OsActionLink to="/os/materials">Open material catalog</OsActionLink>
          </OsActions>
        </div>
      </OsCard>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OsMetric
          label="Still to allocate"
          value={String(summary.needsAllocation)}
          hint={`of ${summary.count} material lines`}
        />
        <OsMetric label="Planned material value" value={dollars(summary.plannedValue)} />
        <OsMetric label="Allocated material value" value={dollars(summary.allocatedValue)} />
        <OsMetric label="Used material value" value={dollars(summary.usedValue)} />
      </div>
      <p className="text-xs text-muted-foreground">
        Values above cover DPG-supplied materials at captured unit rates, before estimate factors.
        Actual costs come from project expenses.{" "}
        {summary.unknownRates
          ? `${summary.unknownRates} material lines have no recorded rate and are excluded from these values.`
          : ""}{" "}
        {hasBudget
          ? "Additional materials do not change the original accepted budget."
          : "Earlier project records are preserved; no accepted estimate budget is attached yet."}
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
        <OsInput
          label="Search project materials"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Material or scope name"
        />
        <OsSelect label="Show materials" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="active">Active materials</option>
          <option value="needs">Still to allocate</option>
          <option value="archived">Archived additions</option>
          <option value="history">Material history</option>
        </OsSelect>
      </div>
      {filter === "history" ? (
        <p className="text-sm text-muted-foreground">
          These earlier records were replaced by accepted material requirements. Their progress is
          included once in the current plan; the values above exclude these historical rows.
        </p>
      ) : null}
      <OsCard className="overflow-hidden p-0">
        <OsTable
          head={[
            "Material",
            "Planned",
            "Allocated",
            "Used",
            "To allocate",
            "Planned value",
            "Actions",
          ]}
        >
          {shown.map((row) => {
            const progress = materialProgress(row);
            return (
              <tr key={row.id}>
                <td>
                  <p className="font-medium text-foreground">{row.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.scope_name ??
                      (row.source_kind === "LEGACY"
                        ? "Earlier project plan"
                        : "Additional material")}{" "}
                    · {labelize(row.responsibility)}
                  </p>
                  {row.is_archived ? <OsPill label="Archived" /> : null}
                  {row.reconciled_to_id ? <OsPill label="Earlier record" /> : null}
                </td>
                <td>
                  {quantity(row.quantity_required)} {row.unit_code}
                </td>
                <td>
                  {quantity(row.quantity_allocated)} {row.unit_code}
                </td>
                <td>
                  {quantity(row.quantity_consumed)} {row.unit_code}
                </td>
                <td className={progress.remaining > 0 ? "text-accent" : ""}>
                  {row.reconciled_to_id ? "—" : `${quantity(progress.remaining)} ${row.unit_code}`}
                </td>
                <td>
                  {dollars(progress.plannedValue)}
                  {row.responsibility !== "DPG" ? (
                    <p className="text-xs text-muted-foreground">
                      Supplied by {labelize(row.responsibility)}
                    </p>
                  ) : null}
                </td>
                <td>
                  <OsActions label={`Actions for ${row.name}`}>
                    <OsActionButton
                      action={
                        editable && !row.is_archived && !row.reconciled_to_id ? "edit" : "open"
                      }
                      onClick={() => setEditing(row)}
                    >
                      {row.reconciled_to_id
                        ? "View earlier record"
                        : editable && !row.is_archived
                          ? "Update progress"
                          : "View details"}
                    </OsActionButton>
                    {row.reconciled_to_id ? (
                      <OsActionButton
                        action="open"
                        onClick={() =>
                          setEditing(rows.find((m) => m.id === row.reconciled_to_id) ?? null)
                        }
                      >
                        Open current material
                      </OsActionButton>
                    ) : null}
                    {editable &&
                    !row.reconciled_to_id &&
                    row.source_kind === "ADDITIONAL" &&
                    !row.quantity_allocated &&
                    !row.quantity_consumed ? (
                      <OsActionButton
                        action={row.is_archived ? "restore" : "archive"}
                        onClick={() => {
                          archive.reset();
                          setArchiving(row);
                        }}
                      />
                    ) : null}
                  </OsActions>
                </td>
              </tr>
            );
          })}
        </OsTable>
        {!shown.length ? (
          <OsEmpty
            message={
              rows.length
                ? "No materials match this view."
                : "No project materials yet. Create a project budget from an accepted estimate, or add a material to this job."
            }
          />
        ) : null}
      </OsCard>
      {editing ? (
        <MaterialProgressDialog
          key={editing.id}
          row={editing}
          editable={editable && !editing.is_archived && !editing.reconciled_to_id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
      {adding ? (
        <AddProjectMaterial
          projectId={projectId}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            refresh();
          }}
        />
      ) : null}
      {archiving ? (
        <OsConfirmAction
          title={`${archiving.is_archived ? "Restore" : "Archive"} ${archiving.name}?`}
          description="This changes the active project material list. The original budget and earlier records stay available."
          confirmLabel={archiving.is_archived ? "Restore material" : "Archive material"}
          pending={archive.isPending}
          error={archive.error?.message}
          onCancel={() => setArchiving(null)}
          onConfirm={() => archive.mutate(archiving)}
        />
      ) : null}
    </div>
  );
}

function MaterialProgressDialog({
  row,
  editable,
  onClose,
  onSaved,
}: {
  row: ProjectMaterial;
  editable: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [allocated, setAllocated] = useState(String(row.quantity_allocated));
  const [used, setUsed] = useState(String(row.quantity_consumed));
  const [notes, setNotes] = useState(row.notes ?? "");
  const progress = materialProgress(row);
  const save = useMutation({
    mutationFn: async () => {
      validateMaterialProgress(allocated, used);
      const result = await supabase
        .from("project_materials")
        .update({
          quantity_allocated: Number(allocated),
          quantity_consumed: Number(used),
          notes: notes.trim() || null,
        })
        .eq("id", row.id)
        .eq("revision", row.revision)
        .select("id")
        .single();
      if (result.error)
        throw new Error(
          result.error.code === "PGRST116"
            ? "Someone updated this material. Close this window, refresh the project, and try again."
            : result.error.message,
        );
    },
    onSuccess: onSaved,
  });
  return (
    <OsDialog
      title={`${editable ? "Update progress" : "Material details"} · ${row.name}`}
      onClose={() => {
        if (!save.isPending) onClose();
      }}
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (editable) save.mutate();
        }}
      >
        {row.reconciled_to_id ? (
          <p className="text-sm text-muted-foreground">
            This earlier record is permanently read only. Its allocated and used quantities were
            carried into the accepted plan. It is excluded from current project totals.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <OsField
            label="Planned quantity (includes waste)"
            value={`${quantity(row.quantity_required)} ${row.unit_code}`}
          />
          <OsField label="Captured unit rate" value={dollars(row.unit_cost)} />
          <OsField label="Allocated value" value={dollars(progress.allocatedValue)} />
          <OsField label="Used value" value={dollars(progress.usedValue)} />
        </div>
        <p className="text-sm text-muted-foreground">
          Supplied by {labelize(row.responsibility)}. Enter totals for this project, including
          earlier progress. Used material remains part of the allocated total.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <OsInput
            label={`Total allocated (${row.unit_code})`}
            type="number"
            min="0"
            step="any"
            required
            value={allocated}
            disabled={!editable || save.isPending}
            onChange={(e) => setAllocated(e.target.value)}
          />
          <OsInput
            label={`Total used (${row.unit_code})`}
            type="number"
            min="0"
            step="any"
            required
            value={used}
            disabled={!editable || save.isPending}
            onChange={(e) => setUsed(e.target.value)}
          />
        </div>
        <OsTextarea
          label="Project material notes"
          value={notes}
          disabled={!editable || save.isPending}
          onChange={(e) => setNotes(e.target.value)}
        />
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {save.error.message}
          </p>
        ) : null}
        <OsActions>
          {editable ? (
            <OsButton type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save progress"}
            </OsButton>
          ) : null}
          <OsButton type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
            {editable ? "Cancel" : "Close details"}
          </OsButton>
        </OsActions>
      </form>
    </OsDialog>
  );
}

function AddProjectMaterial({
  projectId,
  onClose,
  onSaved,
}: {
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data: session } = useOsSession();
  const [form, setForm] = useState({
    materialId: "",
    name: "",
    unit: "",
    quantity: "",
    rate: "",
    responsibility: "DPG",
    notes: "",
  });
  const catalog = useQuery({
    queryKey: ["project-material-catalog"],
    queryFn: async () => {
      const result = await supabase
        .from("materials")
        .select("id, name, default_unit_code, default_unit_cost")
        .eq("is_active", true)
        .order("name");
      if (result.error) throw result.error;
      return result.data;
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (
        !form.name.trim() ||
        !form.unit.trim() ||
        !form.quantity.trim() ||
        !Number.isFinite(Number(form.quantity)) ||
        Number(form.quantity) <= 0
      )
        throw new Error("Enter a material name, unit, and quantity greater than zero.");
      if (form.rate.trim() && (!Number.isFinite(Number(form.rate)) || Number(form.rate) < 0))
        throw new Error("Enter a valid rate, or leave it blank if it is unknown.");
      const result = await supabase.from("project_materials").insert({
        project_id: projectId,
        material_id: form.materialId || null,
        name: form.name.trim(),
        unit_code: form.unit.trim().toUpperCase(),
        quantity_required: Number(form.quantity),
        unit_cost: form.rate.trim() ? Number(form.rate) : null,
        responsibility: form.responsibility,
        notes: form.notes.trim() || null,
        created_by: session?.userId ?? null,
      });
      if (result.error) throw result.error;
    },
    onSuccess: onSaved,
  });
  return (
    <OsDialog
      title="Add material to this project"
      onClose={() => {
        if (!save.isPending) onClose();
      }}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <p className="text-sm text-muted-foreground">
          This adds an operational material requirement. It does not change the original contract or
          budget. Include any waste in the planned quantity.
        </p>
        <OsSelect
          label="Choose from the material catalog"
          value={form.materialId}
          disabled={save.isPending}
          onChange={(e) => {
            const m = catalog.data?.find((m) => m.id === e.target.value);
            setForm((f) => ({
              ...f,
              materialId: m?.id ?? "",
              name: m?.name ?? "",
              unit: m?.default_unit_code ?? "",
              rate: m ? String(m.default_unit_cost) : "",
            }));
          }}
        >
          <option value="">Enter a custom material</option>
          {catalog.data?.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </OsSelect>
        {catalog.error ? (
          <p role="alert" className="text-sm text-destructive">
            The catalog could not load. You can enter a custom material.{" "}
            <OsButton type="button" variant="ghost" onClick={() => void catalog.refetch()}>
              Retry catalog
            </OsButton>
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <OsInput
            label="Material name"
            required
            value={form.name}
            disabled={save.isPending}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
          <OsInput
            label="Unit (for example SQFT or TON)"
            required
            value={form.unit}
            disabled={save.isPending}
            onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value, rate: "" }))}
          />
          <OsInput
            label="Planned quantity, including waste"
            required
            type="number"
            min="0"
            step="any"
            value={form.quantity}
            disabled={save.isPending}
            onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
          />
          <OsInput
            label="Unit rate ($), leave blank if unknown"
            type="number"
            min="0"
            step="any"
            value={form.rate}
            disabled={save.isPending}
            onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))}
          />
        </div>
        <OsSelect
          label="Supplied by"
          value={form.responsibility}
          disabled={save.isPending}
          onChange={(e) => setForm((f) => ({ ...f, responsibility: e.target.value }))}
        >
          {["DPG", "SUBCONTRACTOR", "CUSTOMER", "OTHER"].map((r) => (
            <option key={r} value={r}>
              {labelize(r)}
            </option>
          ))}
        </OsSelect>
        <OsTextarea
          label="Notes / reason for adding"
          value={form.notes}
          disabled={save.isPending}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
        />
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {save.error.message}
          </p>
        ) : null}
        <OsActions>
          <OsButton type="submit" disabled={save.isPending}>
            {save.isPending ? "Adding…" : "Add project material"}
          </OsButton>
          <OsButton type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
            Cancel
          </OsButton>
        </OsActions>
      </form>
    </OsDialog>
  );
}
