import {PostedReceiptDetails} from "./posted-receipt-details";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { OsActionButton, OsActionLink } from "./os-actions";
import { RecordMediaPanel } from "./record-media-panel";
import { OsButton, OsDialog } from "./os-form";
import { OsField, labelize, shortDate } from "./os-ui";

type Kind = "invoices" | "payments" | "expenses";
const names = { invoices: "invoice", payments: "payment", expenses: "expense" };
const fields: Record<Kind, { key: string; label: string; format?: "money" | "date" | "status" }[]> =
  {
    invoices: [
      { key: "invoice_number", label: "Invoice" },
      { key: "status", label: "Status", format: "status" },
      { key: "milestone", label: "Milestone" },
      { key: "issue_date", label: "Issued", format: "date" },
      { key: "due_date", label: "Due", format: "date" },
      { key: "subtotal", label: "Subtotal", format: "money" },
      { key: "tax", label: "Tax", format: "money" },
      { key: "total", label: "Total", format: "money" },
      { key: "notes", label: "Notes" },
    ],
    payments: [
      { key: "payment_code", label: "Payment" },
      { key: "amount", label: "Amount", format: "money" },
      { key: "payment_date", label: "Payment date", format: "date" },
      { key: "method", label: "Method" },
      { key: "reference", label: "Reference" },
      { key: "notes", label: "Notes" },
    ],
    expenses: [
      { key: "vendor", label: "Vendor" },
      { key: "category", label: "Category" },
      { key: "amount", label: "Amount", format: "money" },
      { key: "expense_date", label: "Expense date", format: "date" },
      { key: "payment_method", label: "Payment method" },
      { key: "description", label: "Description" },
    ],
  };

export function OsFinancialRecordButton({ kind, id }: { kind: Kind; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <OsActionButton action="open" onClick={() => setOpen(true)}>
        View {names[kind]}
      </OsActionButton>
      {open ? <FinancialRecord kind={kind} id={id} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
function FinancialRecord({ kind, id, onClose }: { kind: Kind; id: string; onClose: () => void }) {
  const query = useQuery({
    queryKey: ["os-financial-record", kind, id],
    queryFn: async () => {
      const result = await supabase.from(kind).select("*").eq("id", id).single();
      if (result.error) throw result.error;
      return result.data;
    },
  });
  const record = query.data as Record<string, unknown> | undefined;
  const currency = (value: unknown) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
    }).format(Number(value));
  return (
    <OsDialog
      title={`${names[kind][0]!.toUpperCase()}${names[kind].slice(1)} details`}
      onClose={onClose}
    >
      {query.error ? (
        <div role="alert">
          <p className="text-sm text-destructive">
            This record could not be loaded. {query.error.message}
          </p>
          <OsButton variant="ghost" className="mt-3" onClick={() => query.refetch()}>
            Try again
          </OsButton>
        </div>
      ) : !record ? (
        <p role="status">Loading details…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields[kind].map((field) => {
              const value = record[field.key];
              return (
                <OsField
                  key={field.key}
                  label={field.label}
                  value={
                    value == null || value === ""
                      ? "—"
                      : field.format === "money"
                        ? currency(value)
                        : field.format === "date"
                          ? shortDate(String(value))
                          : field.format === "status"
                            ? labelize(String(value))
                            : String(value)
                  }
                />
              );
            })}
          </div>
          {kind === "expenses" && typeof record["receipt_url"] === "string" && record["receipt_url"].startsWith("receipt-private:") ? <PostedReceiptDetails expenseId={id}/> : null}
          <div className="mt-5 flex flex-wrap gap-2">
            {typeof record["project_id"] === "string" ? (
              <OsActionLink to="/os/projects/$id" params={{ id: record["project_id"] }}>
                Open project
              </OsActionLink>
            ) : null}
            {typeof record["contact_id"] === "string" ? (
              <OsActionLink to="/os/contacts/$id" params={{ id: record["contact_id"] }}>
                Open contact
              </OsActionLink>
            ) : null}
            {kind === "payments" && typeof record["invoice_id"] === "string" ? (
              <OsFinancialRecordButton kind="invoices" id={record["invoice_id"]} />
            ) : null}
          </div>
          {kind === "invoices" ? (
            <div className="mt-5">
              <RecordMediaPanel
                recordType="invoice"
                recordId={id}
                projectId={typeof record["project_id"] === "string" ? record["project_id"] : null}
              />
            </div>
          ) : null}
        </>
      )}
      <div className="mt-5 flex justify-end">
        <OsButton variant="ghost" onClick={onClose}>
          Close
        </OsButton>
      </div>
    </OsDialog>
  );
}