type Invoice = { id: string; status: string; total: number };
type Payment = { invoice_id: string | null; amount: number };

/** Cash receipts are counted once. Only a receipt linked to an invoice reduces its balance. */
export function reconcileInvoices<T extends Invoice>(invoices: T[], payments: Payment[]) {
  const byInvoice = new Map<string, number>();
  let cash = 0,
    unallocated = 0;
  for (const payment of payments) {
    const cents = Math.round(payment.amount * 100);
    cash += cents;
    if (payment.invoice_id === null) unallocated += cents;
    else byInvoice.set(payment.invoice_id, (byInvoice.get(payment.invoice_id) ?? 0) + cents);
  }
  let billed = 0,
    outstanding = 0;
  const issued = invoices
    .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
    .map((invoice) => {
      const total = Math.round(invoice.total * 100);
      const remaining = Math.max(0, total - (byInvoice.get(invoice.id) ?? 0));
      billed += total;
      outstanding += remaining;
      return { ...invoice, balance: remaining / 100 };
    });
  return {
    issued,
    invoiced: billed / 100,
    collected: cash / 100,
    unallocated_payments: unallocated / 100,
    outstanding: outstanding / 100,
  };
}

/** Same overdue ledger rule for executive briefings and the financial dashboard. */
export function overdueInvoices<T extends Invoice & { due_date: string | null; balance: number }>(issued: T[], today: string) {
  return issued.filter(i => i.balance > 0 && (i.status === "OVERDUE" || (i.due_date !== null && i.due_date < today)))
    .sort((a,b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.balance-a.balance || a.id.localeCompare(b.id));
}
