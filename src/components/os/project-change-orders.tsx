import { ChangeImpactReview } from "./change-impact-review";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { calcProjectBudget, type ProjectBudgetRow } from "@/lib/estimating/calc";
import {
  budgetMoney,
  parseChangeAmount,
  useCanManageChangeOrders,
  type ChangeOrder,
} from "@/lib/change-orders";
import { ChangeOrderApproval } from "./change-order-approval";
import { OsActionButton, OsActions, OsConfirmAction } from "./os-actions";
import { OsButton, OsDialog, OsInput, OsSelect, OsTable, OsTextarea } from "./os-form";
import { OsCard, OsEmpty, OsField, OsMetric, OsPill, labelize, shortDate } from "./os-ui";

type Action =
  | { kind: "impact"; row: ChangeOrder }
  | { kind: "new"; adjusts?: ChangeOrder }
  | { kind: "edit" | "view" | "approve" | "cost"; row: ChangeOrder }
  | { kind: "status"; row: ChangeOrder; status: "DRAFT" | "SENT" | "DECLINED" | "VOID" };
const statusActions = {
  DRAFT: {
    title: "Return to draft",
    description:
      "Return this request to draft to edit its scope and amounts. Its earlier sent version stays in history.",
  },
  SENT: {
    title: "Mark as sent",
    description:
      "Record that this change was sent to the customer outside the CRM. This does not send a message or update the project budget.",
  },
  DECLINED: {
    title: "Mark declined",
    description: "Keep this declined request in history. It will not change the project budget.",
  },
  VOID: {
    title: "Discard request",
    description:
      "Keep this request in history as discarded. It will not change the project budget.",
  },
};

export function ProjectChangeOrders({
  project,
  rows,
}: {
  project: ProjectBudgetRow & { status: string };
  rows: ChangeOrder[];
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const permission = useCanManageChangeOrders();
  const editable = permission.data === true && !["COMPLETE", "CANCELLED"].includes(project.status);
  const client = useQueryClient();
  const budget = calcProjectBudget(project, rows);
  const pending = rows.filter((r) => ["DRAFT", "SENT"].includes(r.status));
  const shown = rows.filter(
    (r) =>
      (filter === "all" ||
        (filter === "pending"
          ? ["DRAFT", "SENT"].includes(r.status)
          : filter === "APPROVED"
            ? r.status === "APPROVED"
            : !["DRAFT", "SENT", "APPROVED"].includes(r.status))) &&
      `${r.code} ${r.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const saved = () => {
    setAction(null);
    for (const key of [
      "os-project",
      "os-projects",
      "os-financials",
      "os-reports",
      "os-command-center",
      "os-accounting-workspace",
    ])
      void client.invalidateQueries({ queryKey: [key] });
  };
  const transition = useMutation({
    mutationFn: async (a: Extract<Action, { kind: "status" }>) => {
      const result = await supabase.rpc("transition_project_change_order", {
        _id: a.row.id,
        _expected_revision: a.row.revision,
        _status: a.status,
      });
      if (result.error) throw result.error;
    },
    onSuccess: saved,
  });
  const choose = (next: Action) => {
    transition.reset();
    setAction(next);
  };
  return (
    <div className="space-y-5">
      <OsCard>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold">Project changes</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Track work added or removed after the original plan. Only approved changes update the
              current contract and cost budget. The original accepted budget stays locked.
            </p>
          </div>
          {editable ? (
            <OsActionButton action="add" variant="primary" onClick={() => choose({ kind: "new" })}>
              New change order
            </OsActionButton>
          ) : null}
        </div>
        {["COMPLETE", "CANCELLED"].includes(project.status) ? (
          <p className="mt-3 text-sm text-accent">
            This project is closed. Reopen it to record a budget change.
          </p>
        ) : null}
        {permission.error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Could not check editing access.{" "}
            <OsButton variant="ghost" onClick={() => void permission.refetch()}>
              Retry access check
            </OsButton>
          </p>
        ) : null}
      </OsCard>
      <div className="grid gap-3 sm:grid-cols-3">
        <OsMetric
          label="Approved contract changes"
          value={budgetMoney(budget.approvedContractChange)}
        />
        <OsMetric
          label="Approved cost changes"
          value={budgetMoney(budget.approvedKnownCostChange)}
          hint={
            budget.missingCostCount
              ? `${budget.missingCostCount} earlier costs still need recording`
              : "Includes additions and credits"
          }
        />
        <OsMetric
          label="Awaiting a decision"
          value={String(pending.length)}
          hint="Draft and sent requests"
        />
      </div>
      {budget.missingCostCount ? (
        <OsCard className="border-accent/40">
          <p className="text-sm">
            {budget.missingCostCount} approved change orders have no recorded cost impact. Their
            contract values are included; profit and margin remain unavailable until those costs are
            recorded. Open each earlier change to record its cost.
          </p>
        </OsCard>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <OsInput
          label="Search change orders"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Number or scope description"
        />
        <OsSelect label="Show changes" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All changes</option>
          <option value="pending">Awaiting a decision</option>
          <option value="APPROVED">Approved</option>
          <option value="closed">Declined / discarded / earlier</option>
        </OsSelect>
      </div>
      <OsCard className="overflow-hidden p-0">
        <OsTable head={["Change order", "Status", "Contract change", "Cost change", "Actions"]}>
          {shown.map((row) => (
            <tr key={row.id}>
              <td>
                <p className="font-semibold">{row.code}</p>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  {row.description || "No scope description recorded"}
                </p>
                {row.adjusts_change_order_id ? (
                  <p className="mt-1 text-xs text-accent">
                    Adjusts{" "}
                    {rows.find((r) => r.id === row.adjusts_change_order_id)?.code ??
                      "an earlier change"}
                  </p>
                ) : null}
              </td>
              <td>
                <OsPill
                  label={row.status === "VOID" ? "Discarded" : labelize(row.status)}
                  tone={row.status === "APPROVED" ? "good" : "muted"}
                />
              </td>
              <td>{budgetMoney(row.amount)}</td>
              <td>{budgetMoney(row.cost_impact)}</td>
              <td>
                <OsActions label={`Actions for ${row.code}`}>
                  <OsActionButton action="open" onClick={() => choose({ kind: "view", row })}>
                    View change
                  </OsActionButton>
                  {editable && row.status === "DRAFT" ? (
                    <OsActionButton action="edit" onClick={() => choose({ kind: "edit", row })}>
                      Edit draft
                    </OsActionButton>
                  ) : null}
                  {editable && ["DRAFT", "SENT"].includes(row.status) ? <OsActionButton action="open" onClick={()=>choose({kind:"impact",row})}>Preview impact</OsActionButton> : null}
                  {editable && ["DRAFT", "SENT"].includes(row.status) ? (
                    <OsActionButton action="save" onClick={() => choose({ kind: "approve", row })}>
                      Review approval
                    </OsActionButton>
                  ) : null}
                </OsActions>
              </td>
            </tr>
          ))}
        </OsTable>
        {!shown.length ? (
          <OsEmpty
            message={
              rows.length
                ? "No changes match this view."
                : "No change orders yet. Add a draft when the scope or price changes."
            }
          />
        ) : null}
      </OsCard>
      {action?.kind === "new" || action?.kind === "edit" ? (
        <ChangeOrderEditor
          key={action.kind === "edit" ? action.row.id : "new"}
          projectId={project.id}
          row={action.kind === "edit" ? action.row : undefined}
          adjusts={
            action.kind === "new"
              ? action.adjusts
              : rows.find((r) => r.id === action.row.adjusts_change_order_id)
          }
          onClose={() => setAction(null)}
          onSaved={saved}
        />
      ) : null}
      {action?.kind === "cost" ? (
        <ChangeOrderEditor
          projectId={project.id}
          row={action.row}
          costOnly
          onClose={() => setAction(null)}
          onSaved={saved}
        />
      ) : null}
      {action?.kind === "view" ? (
        <ChangeOrderDetails
          row={action.row}
          editable={editable}
          choose={choose}
          onClose={() => setAction(null)}
        />
      ) : null}
      {action?.kind === "impact" ? <ChangeImpactReview projectId={project.id} code={action.row.code} onClose={()=>setAction(null)}/> : null}
      {action?.kind === "approve" ? (
        <ChangeOrderApproval id={action.row.id} onClose={() => setAction(null)} onSaved={saved} />
      ) : null}
      {action?.kind === "status" ? (
        <OsConfirmAction
          title={`${statusActions[action.status].title} · ${action.row.code}`}
          description={statusActions[action.status].description}
          confirmLabel={statusActions[action.status].title}
          destructive={action.status === "VOID"}
          pending={transition.isPending}
          error={transition.error?.message}
          onCancel={() => setAction(null)}
          onConfirm={() => transition.mutate(action)}
        />
      ) : null}
    </div>
  );
}

function ChangeOrderEditor({
  projectId,
  row,
  adjusts,
  costOnly = false,
  onClose,
  onSaved,
}: {
  projectId: string;
  row?: ChangeOrder | undefined;
  adjusts?: ChangeOrder | undefined;
  costOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [id] = useState(() => row?.id ?? crypto.randomUUID());
  const [description, setDescription] = useState(row?.description ?? "");
  const [amount, setAmount] = useState(row ? String(row.amount) : "");
  const [cost, setCost] = useState(row?.cost_impact == null ? "" : String(row.cost_impact));
  const [notes, setNotes] = useState(row?.cost_notes ?? "");
  const save = useMutation({
    mutationFn: async () => {
      const costImpact = parseChangeAmount(cost);
      if (costOnly) {
        if (!notes.trim())
          throw new Error("Record the quote, calculation or other basis for this earlier cost.");
        const result = await supabase.rpc("record_earlier_change_order_cost", {
          _id: id,
          _expected_revision: row!.revision,
          _cost_impact: costImpact,
          _cost_notes: notes.trim(),
        });
        if (result.error) throw result.error;
      } else {
        if (!description.trim()) throw new Error("Describe the work being added or removed.");
        const result = await supabase.rpc("save_project_change_order", {
          _id: id,
          _project_id: projectId,
          // NULL revision means "create a new draft" in the RPC; the generated
          // type is non-nullable, so cast the intentional null.
          _expected_revision: (row?.revision ?? null) as unknown as number,
          _description: description.trim(),
          _amount: parseChangeAmount(amount),
          _cost_impact: costImpact,
          _cost_notes: notes.trim(),
          _adjusts_id: (row?.adjusts_change_order_id ?? adjusts?.id ?? null) as unknown as string,
        });
        if (result.error) throw result.error;
      }
    },
    onSuccess: onSaved,
  });
  return (
    <OsDialog
      title={
        costOnly
          ? `Record missing cost · ${row!.code}`
          : row
            ? `Edit draft · ${row.code}`
            : adjusts
              ? `Adjust ${adjusts.code}`
              : "New change order"
      }
      onClose={() => {
        if (!save.isPending) onClose();
      }}
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <p className="text-sm text-muted-foreground">
          {costOnly
            ? "Record the cost-budget impact of this earlier approved change. Its customer price and approval stay unchanged. This cost can be recorded once; later corrections need an adjustment."
            : "Save a draft, then review it before recording customer approval. Enter positive amounts for additions and negative amounts for credits or cost reductions. Use zero when there is no change."}
        </p>
        {adjusts ? (
          <OsField
            label="Adjustment to"
            value={`${adjusts.code} · ${adjusts.description ?? "Earlier approved change"}`}
          />
        ) : null}
        {costOnly ? (
          <OsField label="Approved contract change" value={budgetMoney(row!.amount)} />
        ) : (
          <OsTextarea
            label="Scope added or removed"
            required
            value={description}
            disabled={save.isPending}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {!costOnly ? (
            <OsInput
              label="Contract change ($)"
              type="number"
              step="0.01"
              required
              value={amount}
              disabled={save.isPending}
              onChange={(e) => setAmount(e.target.value)}
            />
          ) : null}
          <OsInput
            label="Cost budget change ($)"
            type="number"
            step="0.01"
            required
            value={cost}
            disabled={save.isPending}
            onChange={(e) => setCost(e.target.value)}
          />
        </div>
        <OsTextarea
          label={costOnly ? "Cost basis / source (required)" : "Internal cost basis / notes"}
          required={costOnly}
          value={notes}
          disabled={save.isPending}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Quote, labor allowance, materials and other cost assumptions"
        />
        <p className="text-xs text-muted-foreground">
          This updates budget planning. Record actual spending in Expenses and any material
          requirements in the project’s Materials tab.
        </p>
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {save.error.message}
          </p>
        ) : null}
        <OsActions>
          <OsButton type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : costOnly ? "Record earlier cost" : "Save draft"}
          </OsButton>
          <OsButton type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
            Cancel
          </OsButton>
        </OsActions>
      </form>
    </OsDialog>
  );
}

function ChangeOrderDetails({
  row,
  editable,
  choose,
  onClose,
}: {
  row: ChangeOrder;
  editable: boolean;
  choose: (action: Action) => void;
  onClose: () => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const history = useQuery({
    queryKey: ["os-change-history", row.id, row.revision],
    enabled: historyOpen,
    queryFn: async () => {
      const result = await supabase
        .from("change_order_events")
        .select("*")
        .eq("change_order_id", row.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (result.error) throw result.error;
      const actors = [...new Set(result.data.flatMap((e) => (e.actor_id ? [e.actor_id] : [])))];
      const profiles = actors.length
        ? await supabase.from("profiles").select("id, full_name").in("id", actors)
        : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      return {
        events: result.data,
        names: new Map(profiles.data?.map((p) => [p.id, p.full_name])),
      };
    },
  });
  return (
    <OsDialog title={`Change order · ${row.code}`} onClose={onClose}>
      <div className="space-y-5">
        <OsPill label={row.status === "VOID" ? "Discarded" : labelize(row.status)} />
        <p className="whitespace-pre-wrap text-sm">
          {row.description || "No scope description recorded."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <OsField label="Contract change" value={budgetMoney(row.amount)} />
          <OsField label="Cost budget change" value={budgetMoney(row.cost_impact)} />
          <OsField label="Approval date" value={shortDate(row.approved_on ?? row.approved_at)} />
          <OsField
            label="Customer approval reference"
            value={row.approval_reference || "Not recorded"}
          />
        </div>
        <OsField label="Internal cost basis" value={row.cost_notes || "Not recorded"} />
        {row.status === "APPROVED" ? (
          <p className="text-sm text-muted-foreground">
            This approved change is locked. Use a separate adjustment for corrections to its price
            or cost budget.
          </p>
        ) : null}
        {editable ? (
          <OsActions>
            {row.status === "DRAFT" ? (
              <>
                <OsActionButton action="edit" onClick={() => choose({ kind: "edit", row })}>
                  Edit draft
                </OsActionButton>
                <OsActionButton
                  action="save"
                  onClick={() => choose({ kind: "status", row, status: "SENT" })}
                >
                  Mark as sent
                </OsActionButton>
              </>
            ) : null}
            {row.status === "SENT" ? (
              <>
                <OsActionButton
                  action="restore"
                  onClick={() => choose({ kind: "status", row, status: "DRAFT" })}
                >
                  Return to draft
                </OsActionButton>
                <OsActionButton
                  action="archive"
                  onClick={() => choose({ kind: "status", row, status: "DECLINED" })}
                >
                  Mark declined
                </OsActionButton>
              </>
            ) : null}
            {["DRAFT", "SENT"].includes(row.status) ? (
              <>
                <OsActionButton
                  action="save"
                  variant="primary"
                  onClick={() => choose({ kind: "approve", row })}
                >
                  Review approval
                </OsActionButton>
                <OsActionButton
                  action="delete"
                  onClick={() => choose({ kind: "status", row, status: "VOID" })}
                >
                  Discard request
                </OsActionButton>
              </>
            ) : null}
            {row.status === "APPROVED" ? (
              <OsActionButton action="add" onClick={() => choose({ kind: "new", adjusts: row })}>
                Create adjustment
              </OsActionButton>
            ) : null}
            {row.status === "APPROVED" && row.is_legacy && row.cost_impact === null ? (
              <OsActionButton action="rate" onClick={() => choose({ kind: "cost", row })}>
                Record missing cost
              </OsActionButton>
            ) : null}
          </OsActions>
        ) : null}
        <div className="border-t border-[var(--os-border)] pt-4">
          <OsActionButton
            action="open"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
          >
            {historyOpen ? "Hide change history" : "View change history"}
          </OsActionButton>
          {historyOpen ? (
            <div className="mt-4 space-y-3">
              {history.isPending ? <p role="status">Loading history…</p> : null}
              {history.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {history.error.message}{" "}
                  <OsButton variant="ghost" onClick={() => void history.refetch()}>
                    Retry history
                  </OsButton>
                </p>
              ) : null}
              {history.data?.events.map((event) => {
                const record = event.record as Partial<ChangeOrder>;
                return (
                  <OsCard key={event.id}>
                    <p className="text-sm font-semibold">{labelize(event.action)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(event.created_at).toLocaleString()} ·{" "}
                      {event.actor_id
                        ? (history.data.names.get(event.actor_id) ?? "Team member")
                        : "Earlier record preserved"}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm">{record.description}</p>
                    <p className="mt-2 text-sm">
                      Contract: {budgetMoney(record.amount ?? 0)} · Cost:{" "}
                      {budgetMoney(record.cost_impact ?? null)}
                    </p>
                    {record.cost_notes ? (
                      <p className="mt-2 text-xs text-muted-foreground">{record.cost_notes}</p>
                    ) : null}
                    {record.approval_reference ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Approval: {record.approval_reference} · {shortDate(record.approved_on)}
                      </p>
                    ) : null}
                  </OsCard>
                );
              })}
              {history.data?.events.length === 50 ? (
                <p className="text-xs text-muted-foreground">Showing the 50 most recent events.</p>
              ) : null}
            </div>
          ) : null}
        </div>
        <OsButton variant="ghost" onClick={onClose}>
          Close details
        </OsButton>
      </div>
    </OsDialog>
  );
}
