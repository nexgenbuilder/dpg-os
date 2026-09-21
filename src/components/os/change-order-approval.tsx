import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { calcProjectBudget } from "@/lib/estimating/calc";
import { budgetMoney, type ChangeOrderPreview } from "@/lib/change-orders";
import { OsActionButton, OsActions } from "./os-actions";
import { OsButton, OsDialog, OsInput, OsTable, OsTextarea } from "./os-form";
import { OsCard, OsField } from "./os-ui";

export function ChangeOrderApproval({
  id,
  onClose,
  onSaved,
}: {
  id: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [generation, setGeneration] = useState(0);
  const [pending, setPending] = useState(false);
  const preview = useQuery({
    queryKey: ["os-change-approval", id, generation],
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async () => {
      const result = await supabase.rpc("preview_change_order_approval", { _id: id });
      if (result.error) throw result.error;
      return result.data as unknown as ChangeOrderPreview;
    },
  });
  return (
    <OsDialog
      title="Review customer approval"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      {preview.isPending ? (
        <p role="status">Loading the current project budget…</p>
      ) : preview.error ? (
        <div role="alert" className="space-y-3">
          <p className="text-sm text-destructive">{preview.error.message}</p>
          <OsButton variant="ghost" onClick={() => void preview.refetch()}>
            Retry review
          </OsButton>
          <OsButton variant="ghost" onClick={onClose}>
            Close review
          </OsButton>
        </div>
      ) : (
        <ApprovalReview
          key={`${generation}-${preview.data.review_token}`}
          preview={preview.data}
          onRefresh={() => setGeneration((n) => n + 1)}
          onPending={setPending}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </OsDialog>
  );
}
function ApprovalReview({
  preview,
  onRefresh,
  onPending,
  onClose,
  onSaved,
}: {
  preview: ChangeOrderPreview;
  onRefresh: () => void;
  onPending: (pending: boolean) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const row = preview.change_order;
  const before = calcProjectBudget(preview.project, preview.approved_changes);
  const after = calcProjectBudget(preview.project, [
    ...preview.approved_changes,
    { ...row, status: "APPROVED" },
  ]);
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const approve = useMutation({
    mutationFn: async () => {
      if (!acknowledged || !reference.trim() || !date)
        throw new Error("Review the budget and enter the customer approval date and reference.");
      const result = await supabase.rpc("transition_project_change_order", {
        _id: row.id,
        _expected_revision: row.revision,
        _status: "APPROVED",
        _review_token: preview.review_token,
        _approval_reference: reference.trim(),
        _approved_on: date,
      });
      if (result.error) throw result.error;
    },
    onSuccess: onSaved,
    onSettled: () => onPending(false),
  });
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onPending(true);
        approve.mutate();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{row.code}</p>
          <p className="text-sm text-muted-foreground">{preview.project.name}</p>
        </div>
        <OsActionButton action="restore" disabled={approve.isPending} onClick={onRefresh}>
          Refresh review
        </OsActionButton>
      </div>
      <p className="whitespace-pre-wrap text-sm">{row.description}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <OsField label="Contract change" value={budgetMoney(row.amount)} />
        <OsField label="Cost budget change" value={budgetMoney(row.cost_impact)} />
      </div>
      <OsField label="Internal cost basis" value={row.cost_notes || "No cost notes recorded"} />
      <OsCard className="overflow-hidden p-0">
        <OsTable head={["Project budget", "Current", "After approval"]}>
          <tr>
            <td>Current contract</td>
            <td>{budgetMoney(before.currentContract)}</td>
            <td>{budgetMoney(after.currentContract)}</td>
          </tr>
          <tr>
            <td>{before.missingCostCount ? "Known cost budget" : "Current cost budget"}</td>
            <td>{budgetMoney(before.knownCostBudget)}</td>
            <td>{budgetMoney(after.knownCostBudget)}</td>
          </tr>
        </OsTable>
      </OsCard>
      {before.missingCostCount ? (
        <p className="text-sm text-accent">
          {before.missingCostCount} earlier approved changes still have unknown costs. The cost
          totals above include only recorded amounts; profit remains unavailable until the missing
          costs are recorded.
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Record approval already received from the customer. This saves the approval reference and
        locks the change. It does not send a document, collect a signature, create an expense or
        alter the original accepted budget.
      </p>
      <OsInput
        label="Date the customer approved"
        type="date"
        required
        max={new Date().toISOString().slice(0, 10)}
        value={date}
        disabled={approve.isPending}
        onChange={(e) => setDate(e.target.value)}
      />
      <OsTextarea
        label="Customer approval reference"
        required
        value={reference}
        disabled={approve.isPending}
        onChange={(e) => setReference(e.target.value)}
        placeholder="Who approved, how they approved, and the signed document or message reference"
      />
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--os-border)] p-4 text-sm">
        <input
          className="mt-0.5 size-5 shrink-0 accent-orange-500"
          type="checkbox"
          checked={acknowledged}
          disabled={approve.isPending}
          onChange={(e) => setAcknowledged(e.target.checked)}
        />
        <span>
          Customer approval is on file. I reviewed the scope, price and cost impact shown above.
        </span>
      </label>
      {approve.error ? (
        <p role="alert" className="text-sm text-destructive">
          {approve.error.message}
        </p>
      ) : null}
      <OsActions>
        <OsButton type="submit" disabled={!acknowledged || approve.isPending}>
          {approve.isPending ? "Recording approval…" : "Record approval and update budget"}
        </OsButton>
        <OsButton type="button" variant="ghost" disabled={approve.isPending} onClick={onClose}>
          Cancel
        </OsButton>
      </OsActions>
    </form>
  );
}
