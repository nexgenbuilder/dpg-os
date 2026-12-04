import { expect, it } from "vitest";
import { overdueInvoices, reconcileInvoices } from "./receivables";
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

it("orders actual positive overdue balances and excludes paid balances", () => {
  const ledger = reconcileInvoices([
    {id:"later",status:"PARTIAL",total:100,due_date:"2026-11-30"},
    {id:"earlier",status:"VIEWED",total:20,due_date:"2026-11-01"},
    {id:"paid",status:"OVERDUE",total:50,due_date:"2026-10-01"},
    {id:"future",status:"SENT",total:100,due_date:"2026-12-10"},
  ],[{invoice_id:"paid",amount:50},{invoice_id:"later",amount:30}]);
  expect(overdueInvoices(ledger.issued,"2026-12-03").map(i=>[i.id,i.balance])).toEqual([["earlier",20],["later",70]]);
});
