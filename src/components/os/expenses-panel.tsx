import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Receipt, RefreshCw, Upload, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { extractReceiptFn } from "@/lib/ops/ai-ops.functions";

import { OsCard } from "./os-ui";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function ExpensesPanel() {
  const session = useOsSession();
  const userId = session.data?.userId ?? null;
  const isDaveOrOwner = (session.data?.roles ?? []).includes("owner_admin");
  const qc = useQueryClient();

  const [vendor, setVendor] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Materials");
  const [purpose, setPurpose] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [interval, setInterval] = useState("monthly");
  const [scanning, setScanning] = useState(false);

  const expenses = useQuery({
    queryKey: ["os", "expenses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("id, vendor, expense_date, amount, category, purpose, is_recurring, recurrence_interval, approval_status, approved_at, requested_by")
        .order("expense_date", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const createExpense = useMutation({
    mutationFn: async () => {
      const num = Number(amount);
      if (!vendor.trim()) throw new Error("Enter a vendor name");
      if (!Number.isFinite(num) || num <= 0) throw new Error("Enter an amount greater than 0");
      const { error } = await supabase.from("expenses").insert({
        vendor: vendor.trim(),
        expense_date: expenseDate,
        amount: num,
        category,
        purpose: purpose.trim() || null,
        is_recurring: isRecurring,
        recurrence_interval: isRecurring ? interval : null,
        requested_by: userId,
        entered_by: userId,
        approval_status: "pending_approval",
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setVendor("");
      setAmount("");
      setPurpose("");
      setIsRecurring(false);
      toast.success("Expense recorded (pending Dave's approval)");
      void qc.invalidateQueries();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const decideExpense = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await supabase
        .from("expenses")
        .update({
          approval_status: status,
          approved_by: userId,
          approved_at: new Date().toISOString(),
        })
        .eq("id", id).eq("approval_status","pending_approval").select("id").single();
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, vars) => {
      toast.success(vars.status === "approved" ? "Expense approved" : "Expense rejected");
      void qc.invalidateQueries();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const onScanReceipt = async (file: File | undefined) => {
    if (!file) return;
    setScanning(true);
    try {
      const imageDataUrl = await fileToDataUrl(file);
      const res = await extractReceiptFn({ data: { imageDataUrl, filename: file.name } });
      if (res.vendor) setVendor(res.vendor);
      if (res.expense_date) setExpenseDate(res.expense_date);
      if (res.amount) setAmount(String(res.amount));
      if (res.category) setCategory(res.category);
      if (res.description) setPurpose(res.description);
      toast.success("Receipt scanned — review details and click Save");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not scan receipt");
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-4">
      <OsCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg text-foreground">Company Expenses & OCR Receipts</h2>
            <p className="text-xs text-muted-foreground">
              Scan a receipt photo to pre-fill fields, track one-time or recurring expenses, and record Dave&apos;s approval.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-1.5 text-xs font-medium text-foreground hover:border-[var(--os-accent)]">
            {scanning ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
            {scanning ? "Scanning receipt…" : "Scan receipt photo"}
            <input type="file" accept="image/*" className="hidden" disabled={scanning} onChange={(e) => void onScanReceipt(e.target.files?.[0])} />
          </label>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input placeholder="Vendor name" value={vendor} onChange={(e) => setVendor(e.target.value)} />
          <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
          <Input type="number" step="0.01" placeholder="Amount ($)" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            {["Materials", "Subcontractor", "Equipment", "Fuel & Fleet", "Office & Admin", "Software", "Marketing", "Other"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Textarea
            placeholder="What is this expense for?"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            rows={2}
            className="min-w-[16rem] flex-1"
          />
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
            Recurring
          </label>
          {isRecurring ? (
            <select value={interval} onChange={(e) => setInterval(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-xs">
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
            </select>
          ) : null}
          <Button disabled={createExpense.isPending} onClick={() => createExpense.mutate()}>
            <Receipt className="mr-1.5 size-4" /> Save expense
          </Button>
        </div>
      </OsCard>

      <OsCard className="p-5">
        <h3 className="text-sm font-semibold text-foreground">Recent Expenses</h3>
        <div className="mt-3 space-y-2">
          {(expenses.data ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No expenses recorded yet.</p>
          ) : (
            (expenses.data ?? []).map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {e.vendor} · {fmt(Number(e.amount))}
                    {e.is_recurring ? (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-[var(--os-border)] px-2 py-0.5 text-[10px] uppercase">
                        <RefreshCw className="size-2.5" /> {e.recurrence_interval ?? "recurring"}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {e.expense_date} · {e.category}{e.purpose ? ` · ${e.purpose}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[var(--os-border)] px-2 py-0.5 text-[11px] capitalize">
                    {e.approval_status}
                  </span>
                  {isDaveOrOwner && e.approval_status === "pending_approval" ? (
                    <>
                      <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => decideExpense.mutate({ id: e.id, status: "approved" })}>
                        <CheckCircle2 className="size-3.5 text-emerald-600" /> Approve
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => decideExpense.mutate({ id: e.id, status: "rejected" })}>
                        <XCircle className="size-3.5 text-destructive" /> Reject
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </OsCard>
    </div>
  );
}