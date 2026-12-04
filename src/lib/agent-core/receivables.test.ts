import { expect, it } from "vitest";
import { reconcileInvoices } from "./receivables";
it("reconciles each issued invoice independently of deposits, excess receipts and excluded invoices", () => {
  const invoices = ["PARTIAL", "VIEWED", "VOID", "DRAFT", "PAID"].map((status, id) => ({
    id: String(id),
    status,
    total: 10.5,
  }));
  const payments = [
    { invoice_id: "0", amount: 2.25 },
    { invoice_id: null, amount: 100 },
    { invoice_id: "2", amount: 2 },
    { invoice_id: "3", amount: 3 },
    { invoice_id: "4", amount: 20 },
  ];
  const ledger = reconcileInvoices(invoices, payments);
  expect(ledger).toMatchObject({
    invoiced: 31.5,
    collected: 127.25,
    unallocated_payments: 100,
    outstanding: 18.75,
  });
  expect(ledger.issued.map((i) => i.balance)).toEqual([8.25, 10.5, 0]);
});
