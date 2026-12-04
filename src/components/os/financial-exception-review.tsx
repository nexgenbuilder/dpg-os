import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
import {useCanWrite} from "@/lib/os-permissions";
import {loadFinancialReview} from "@/lib/financial-review-data";
import {OsCard,OsSectionTitle,OsField,money,labelize} from "./os-ui";
import {OsButton} from "./os-form";
import {OsFinancialRecordButton} from "./os-financial-record";
import {Link} from "@tanstack/react-router";
export function FinancialExceptionReview(){
 const {data:session}=useOsSession(),permission=useCanWrite("finance");
 const q=useQuery({queryKey:["os-financials","exception-review",session?.userId],enabled:!!session?.userId&&permission.data===true,queryFn:()=>loadFinancialReview(supabase)});
 if(permission.data!==true)return null;
 const r=q.data;
 return <OsCard className="mb-5">
 <div className="flex flex-wrap items-center justify-between gap-2"><OsSectionTitle>Financial exception review</OsSectionTitle><OsButton variant="ghost" onClick={()=>void q.refetch()}>Refresh review</OsButton></div>
 {q.isLoading?<p>Reviewing complete financial records…</p>:q.error?<p role="alert" className="text-sm text-destructive">Review unavailable. Check permissions and tracking schema, then retry.</p>:r?<div className="space-y-5">
 <p className="text-xs text-muted-foreground">All saved dates · Pacific date {r.localDate} · Not a historical statement</p>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 <OsField label="Unpaid invoice balances" value={money(r.receivables.outstanding)}/>
 <OsField label="Past due by date" value={money(r.receivables.overdueBalance)}/>
 <OsField label="Unallocated payments" value={money(r.receivables.unallocatedPayments)}/>
 <OsField label="Projects over cost budget" value={String(r.costs.overruns.count)}/>
 </div>
 <div><h3 className="mb-2 text-sm font-medium">Receivable aging</h3><div className="grid gap-3 sm:grid-cols-3">{Object.entries(r.receivables.aging).map(([k,v])=><OsField key={k} label={({notDue:"Not yet due",days1to30:"1–30 days",days31to60:"31–60 days",days61to90:"61–90 days",days91plus:"91+ days",unknownDue:"Due date unknown"} as Record<string,string>)[k]??k} value={money(v)}/>)}</div></div>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 <OsField label="Payment allocation exceptions" value={String(r.receivables.paymentExceptions.count)}/>
 <OsField label="Excess invoice allocations" value={String(r.receivables.excessAllocations.count)}/>
 <OsField label="Invoice status discrepancies" value={String(r.receivables.paidStatusMismatch.count+r.receivables.clearedStatusMismatch.count)}/>
 <OsField label="Missing approved cost records" value={String(r.costs.missingApprovedCosts.count)}/>
 <OsField label="Missing receipt references" value={String(r.costs.missingReceiptReferences.count)}/>
 <OsField label="Possible duplicate groups" value={String(r.costs.possibleDuplicateGroups.count)}/>
 <OsField label="Company expenses" value={money(r.costs.companyExpenseTotal)}/>
 <OsField label="Expenses linked to unavailable projects" value={String(r.costs.unmatchedProjectExpenses.count)}/>
 </div>
 <details><summary className="cursor-pointer text-sm font-medium">Review overdue invoices ({r.receivables.overdue.count})</summary><div className="mt-2 space-y-2">{r.receivables.overdue.items.map(i=><div key={i.id} className="flex flex-wrap justify-between gap-2 rounded border p-2 text-sm"><span>{i.invoiceNumber} · {i.dueDate} · {money(i.balance)}</span><OsFinancialRecordButton kind="invoices" id={i.id}/></div>)}{r.receivables.overdue.truncated&&<p className="text-xs">First 25 records shown.</p>}</div></details>
 <details><summary className="cursor-pointer text-sm font-medium">Review payment exceptions ({r.receivables.paymentExceptions.count})</summary><div className="mt-2 space-y-2">{r.receivables.paymentExceptions.items.map(p=><div key={p.id} className="flex flex-wrap justify-between gap-2 rounded border p-2 text-sm"><span>{money(p.amount)} · {p.reasons.map(labelize).join(", ")}</span><OsFinancialRecordButton kind="payments" id={p.id}/></div>)}{r.receivables.paymentExceptions.truncated&&<p className="text-xs">First 25 records shown.</p>}</div></details>
 <details><summary className="cursor-pointer text-sm font-medium">Review cost overruns ({r.costs.overruns.count})</summary><div className="mt-2 space-y-2">{r.costs.overruns.items.map(p=><div key={p.id} className="flex flex-wrap justify-between gap-2 rounded border p-2 text-sm"><Link to="/os/projects/$id" params={{id:p.id}} className="hover:text-accent">{p.name??p.id}</Link><span>{money(p.overrun)} over recorded budget</span></div>)}{r.costs.overruns.truncated&&<p className="text-xs">First 25 records shown.</p>}</div></details>
 <details><summary className="cursor-pointer text-sm font-medium">Expenses missing receipt references ({r.costs.missingReceiptReferences.count})</summary><div className="mt-2 space-y-2">{r.costs.missingReceiptReferences.items.map(e=><div key={e.id} className="flex flex-wrap justify-between gap-2 rounded border p-2 text-sm"><span>{e.vendor} · {e.date} · {money(e.amount)}</span><OsFinancialRecordButton kind="expenses" id={e.id}/></div>)}{r.costs.missingReceiptReferences.truncated&&<p className="text-xs">First 25 records shown.</p>}</div></details>
 <details><summary className="cursor-pointer text-sm font-medium">Possible duplicate expense groups ({r.costs.possibleDuplicateGroups.count})</summary><div className="mt-2 space-y-2">{r.costs.possibleDuplicateGroups.items.map(g=><div key={g.expenseIds[0]} className="rounded border p-2 text-sm"><p>{g.vendor} · {g.date} · {money(g.amount)} · {g.recordCount} records</p><div className="mt-2 flex flex-wrap gap-2">{g.expenseIds.map(id=><OsFinancialRecordButton key={id} kind="expenses" id={id}/>)}</div>{g.truncated&&<p>More matching records exist.</p>}</div>)}{r.costs.possibleDuplicateGroups.truncated&&<p className="text-xs">First 25 groups shown.</p>}</div></details>
 <p className="text-xs text-muted-foreground">Advisory only. Receipt references and repeated purchase amounts need human review. No records changed.</p>
 </div>:null}
 </OsCard>;
}
