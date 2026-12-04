import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Link} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
import {useCanWrite} from "@/lib/os-permissions";
import {accountingDate} from "@/lib/financial-review";
import {periodFor,periodReportCsv,validatePeriod,type Period,type PeriodPreset} from "@/lib/financial-period";
import {loadFinancialPeriod} from "@/lib/financial-period-data";
import {OsCard,OsMetric,OsSectionTitle,OsField,money} from "./os-ui";
import {OsButton,OsInput,OsTable} from "./os-form";
import {OsFinancialRecordButton} from "./os-financial-record";
const presets:{id:PeriodPreset;label:string}[]=[{id:"today",label:"Today"},{id:"week",label:"Week to date"},{id:"month",label:"Month to date"},{id:"previous_month",label:"Previous month"}];
const fmt=(v:number|null)=>v===null?"Cost review needed":money(v);
const change=(n:number)=>n===0?"No change":(n>0?"+":"−")+money(Math.abs(n))+" vs previous range";
function exportReport(report:Parameters<typeof periodReportCsv>[0]){
 const url=URL.createObjectURL(new Blob([periodReportCsv(report)],{type:"text/csv;charset=utf-8;"}));
 const a=document.createElement("a");a.href=url;a.download="dpg-financial-"+report.period.start+"-"+report.period.end+".csv";a.click();URL.revokeObjectURL(url);
}
export function FinancialPeriodReport(){
 const {data:session}=useOsSession(),permission=useCanWrite("finance");
 const [selected,setSelected]=useState<Period>(()=>periodFor("month"));
 const [draft,setDraft]=useState<Period>(()=>periodFor("month"));
 const [error,setError]=useState("");
 const query=useQuery({queryKey:["os-reports","financial-period",session?.userId,selected.start,selected.end],queryFn:()=>loadFinancialPeriod(supabase,selected),enabled:permission.data===true&&!!session?.userId,retry:false});
 const r=query.data;
 const choose=(p:Period)=>{setDraft(p);setSelected(p);setError("");};
 const submit=()=>{try{validatePeriod(draft,new Date());choose(draft);}catch(e){setError(e instanceof Error?e.message:"Invalid date range.");}};
 if(permission.isLoading)return <OsCard>Checking financial reporting permission…</OsCard>;
 if(permission.data!==true)return <OsCard><p role="alert" className="text-sm text-muted-foreground">Financial period reports require finance management permission.</p></OsCard>;
 return <div className="space-y-5">
 <OsCard className="space-y-3">
 <div className="flex flex-wrap justify-between gap-2"><OsSectionTitle>Financial activity reports</OsSectionTitle><div className="flex flex-wrap gap-2"><OsButton variant="ghost" disabled={query.isFetching} onClick={()=>void query.refetch()}>Refresh</OsButton><OsButton disabled={!r||query.isFetching||!!query.error} onClick={()=>{if(r)exportReport(r);}}>Export financial CSV</OsButton></div></div>
 <p className="text-sm text-muted-foreground">Compare recorded activity over Pacific calendar dates with the immediately preceding equal-length period.</p>
 <div className="flex flex-wrap gap-2">{presets.map(p=><OsButton key={p.id} variant="ghost" onClick={()=>choose(periodFor(p.id))}>{p.label}</OsButton>)}</div>
 <form className="grid items-end gap-3 sm:grid-cols-3" onSubmit={e=>{e.preventDefault();submit();}}>
 <OsInput label="From (Pacific)" type="date" required max={accountingDate(new Date())} value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/>
 <OsInput label="Through (inclusive)" type="date" required max={accountingDate(new Date())} value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/>
 <OsButton type="submit">Run report</OsButton></form>
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </OsCard>
 {query.isPending?<OsCard>Loading complete financial records…</OsCard>:query.error?<OsCard><p role="alert" className="text-sm text-destructive">{query.error.message}</p><OsButton variant="ghost" onClick={()=>void query.refetch()}>Retry</OsButton></OsCard>:r?<>
 <p className="text-xs text-muted-foreground">Selected {r.period.start} through {r.period.end} · Compared with {r.previous.start} through {r.previous.end} · {r.days} calendar days</p>
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
 <OsMetric label="Issued invoice value" value={money(r.current.invoiced)} hint={change(r.change.invoiced)}/>
 <OsMetric label="Cash receipts" value={money(r.current.cashReceived)} hint={change(r.change.cashReceived)} accent/>
 <OsMetric label="Recorded expenses" value={money(r.current.recordedExpenses)} hint={change(r.change.recordedExpenses)}/>
 <OsMetric label="Receipts less expenses" value={money(r.current.receiptsLessExpenses)} hint="Not net income or bank cash flow"/>
 </div>
 <OsCard><OsSectionTitle>Financial activity comparison</OsSectionTitle><div className="overflow-x-auto"><OsTable head={["Metric","Selected period","Previous period"]}>
 {([{name:"Issued invoice value",key:"invoiced"},{name:"Cash receipts",key:"cashReceived"},{name:"Recorded expenses",key:"recordedExpenses"},{name:"Unallocated cash",key:"unallocatedCash"},{name:"Receipts less expenses",key:"receiptsLessExpenses"}] as const).map(v=><tr key={v.key} className="border-b"><td className="p-2">{v.name}</td><td className="p-2">{money(r.current[v.key])}</td><td className="p-2">{money(r.prior[v.key])}</td></tr>)}
 </OsTable></div><p className="mt-3 text-xs text-muted-foreground">{r.current.invoiceCount} invoices · {r.current.paymentCount} payments · {r.current.expenseCount} expenses · {r.current.missingReceiptReferences} expenses missing receipt references</p></OsCard>
 <OsCard><OsSectionTitle>{r.trend.granularity==="day"?"Daily":"Monthly"} activity trend</OsSectionTitle><div className="overflow-x-auto"><OsTable head={["Date","Issued invoices","Cash receipts","Recorded expenses"]}>{r.trend.rows.map(v=><tr key={v.label} className="border-b"><td className="p-2">{v.label}</td><td className="p-2">{money(v.invoiced)}</td><td className="p-2">{money(v.cashReceived)}</td><td className="p-2">{money(v.recordedExpenses)}</td></tr>)}</OsTable></div></OsCard>
 <div className="grid gap-4 lg:grid-cols-2">
 <OsCard><OsSectionTitle>Expenses by category</OsSectionTitle><div className="overflow-x-auto"><OsTable head={["Category","Entries","Amount"]}>{r.expenseCategories.items.map(v=><tr key={v.category} className="border-b"><td className="p-2">{v.category}</td><td className="p-2">{v.count}</td><td className="p-2">{money(v.amount)}</td></tr>)}</OsTable></div>{r.expenseCategories.count===0&&<p className="text-sm text-muted-foreground">No expenses in this range.</p>}{r.expenseCategories.truncated&&<p className="mt-2 text-xs">Showing 50 of {r.expenseCategories.count} categories; totals include all categories.</p>}</OsCard>
 <OsCard><OsSectionTitle>Attribution review</OsSectionTitle><div className="grid gap-3"><OsField label="Company expenses in period" value={money(r.otherActivity.companyExpenses)}/><OsField label="Expenses linked to unavailable projects" value={money(r.otherActivity.unavailableProjectExpenses)}/><OsField label="Cash without visible project" value={money(r.otherActivity.cashWithoutVisibleProject)}/></div><p className="mt-3 text-xs text-muted-foreground">Payments linked to invoices use the invoice's project attribution. Company and unavailable records are not silently assigned to jobs.</p></OsCard>
 </div>
 <OsCard><OsSectionTitle>Current saved balances — all saved dates</OsSectionTitle><p className="mb-3 text-xs text-muted-foreground">Independent of the selected reporting period. Not historical as-of balances.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><OsField label="Outstanding invoices" value={money(r.currentSavedBalances.outstanding)}/><OsField label="Overdue by date" value={money(r.currentSavedBalances.overdueByDate)}/><OsField label="Current contract totals" value={money(r.currentSavedBalances.contracted)}/><OsField label="Portfolio projected profit" value={fmt(r.currentSavedBalances.projectedProfit)}/></div>
 {r.currentSavedBalances.missingCostCount>0&&<p className="mt-2 text-sm text-accent">{r.currentSavedBalances.missingCostCount} approved changes have unknown costs.</p>}
 <details className="mt-4"><summary className="cursor-pointer text-sm font-medium">Oldest overdue balances ({r.currentSavedBalances.overdue.count})</summary><div className="mt-2 space-y-2">{r.currentSavedBalances.overdue.items.map(i=><div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-sm"><span>{i.invoiceNumber} · {i.dueDate} · {money(i.balance)}</span><OsFinancialRecordButton kind="invoices" id={i.id}/></div>)}{r.currentSavedBalances.overdue.truncated&&<p className="text-xs">Showing first 25 balances.</p>}</div></details></OsCard>
 <OsCard><OsSectionTitle>Project financial comparisons</OsSectionTitle><p className="mb-3 text-xs text-muted-foreground">Period receipts and expenses alongside current lifetime budget and profit estimates. Overruns ranked first, then unknown costs and period expenses.</p><div className="overflow-x-auto"><OsTable head={["Project","Period cash","Period expense","Current contract","Lifetime cost budget","Recorded lifetime cost","Projected profit","Margin","Overrun"]}>{r.projectComparisons.items.map(p=><tr key={p.id} className="border-b"><td className="p-2 min-w-36"><Link to="/os/projects/$id" params={{id:p.id}} className="hover:text-accent">{p.name}</Link><p className="text-xs text-muted-foreground">{p.code} · {p.status}</p></td><td className="p-2">{money(p.periodCash)}</td><td className="p-2">{money(p.periodExpenses)}</td><td className="p-2">{money(p.currentContract)}</td><td className="p-2">{fmt(p.currentCostBudget)}</td><td className="p-2">{money(p.recordedLifetimeCost)}</td><td className="p-2">{fmt(p.projectedProfit)}</td><td className="p-2">{p.marginPercent===null?"Unknown":p.marginPercent+"%"}</td><td className="p-2">{fmt(p.overrun)}</td></tr>)}</OsTable></div>{r.projectComparisons.truncated&&<p className="mt-2 text-xs">Showing 50 of {r.projectComparisons.count} projects. Portfolio totals include all projects.</p>}</OsCard>
 <OsCard><OsSectionTitle>Report interpretation</OsSectionTitle>{r.notes.map(note=><p key={note} className="mb-2 text-xs text-muted-foreground">{note}</p>)}</OsCard>
 </>:null}
 </div>;
}
