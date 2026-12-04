import {reconcileInvoices} from "./agent-core/receivables";
import {calcProjectPortfolio,round2,type ProjectBudgetRow,type ChangeOrderImpact} from "./estimating/calc";

type Invoice={id:string;invoice_number:string;project_id:string|null;total:number;status:string;due_date:string|null};
type Payment={id:string;invoice_id:string|null;project_id:string|null;amount:number};
type Expense={id:string;project_id:string|null;vendor:string;category:string;expense_date:string;amount:number;receipt_url:string|null};
type Project=ProjectBudgetRow&{name:string;project_code:string;status:string};
export function accountingDate(now:Date){
 const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 return ["year","month","day"].map(t=>p.find(x=>x.type===t)?.value??"").join("-");
}
const day=(s:string|null)=>{if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=Date.parse(s+"T00:00:00Z");return Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s?d/86400000:null;};
const cents=(n:number)=>Math.round(n*100);
const dollars=(n:number)=>n/100;
const limited=<T>(rows:T[])=>({count:rows.length,items:rows.slice(0,25),truncated:rows.length>25});
export function reviewFinancials(projects:Project[],invoices:Invoice[],payments:Payment[],expenses:Expense[],changes:ChangeOrderImpact[],now:Date,effectiveCosts:Expense[]=expenses){
 const today=accountingDate(now),todayDay=day(today)!;
 const invoiceMap=new Map(invoices.map(i=>[i.id,i])),projectMap=new Map(projects.map(p=>[p.id,p]));
 const ledger=reconcileInvoices(invoices,payments);
 const allocated=new Map<string,number>();
 for(const p of payments)if(p.invoice_id)allocated.set(p.invoice_id,(allocated.get(p.invoice_id)??0)+cents(p.amount));
 const buckets={notDue:0,days1to30:0,days31to60:0,days61to90:0,days91plus:0,unknownDue:0};
 const overdue=ledger.issued.filter(i=>i.balance>0&&day(i.due_date)!==null&&day(i.due_date)!<todayDay).sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date))||a.id.localeCompare(b.id));
 for(const i of ledger.issued){if(i.balance<=0)continue;const d=day(i.due_date);const age=d===null?null:todayDay-d;const key=age===null?"unknownDue":age<=0?"notDue":age<=30?"days1to30":age<=60?"days31to60":age<=90?"days61to90":"days91plus";buckets[key]+=cents(i.balance);}
 const paidMismatch=ledger.issued.filter(i=>i.status==="PAID"&&i.balance>0);
 const clearedMismatch=ledger.issued.filter(i=>i.balance===0&&["OVERDUE","PARTIAL","SENT","VIEWED"].includes(i.status));
 const badPayments=payments.flatMap(p=>{
   const invoice=p.invoice_id?invoiceMap.get(p.invoice_id):undefined;
   const reasons:string[]=[];
   if(p.invoice_id&&!invoice)reasons.push("INVOICE_NOT_VISIBLE");
   if(invoice&&["DRAFT","VOID"].includes(invoice.status))reasons.push("NON_ISSUED_INVOICE");
   if(invoice&&p.project_id!==null&&p.project_id!==invoice.project_id)reasons.push("PROJECT_MISMATCH");
   if(!p.invoice_id&&p.project_id&&!projectMap.has(p.project_id))reasons.push("PROJECT_NOT_VISIBLE");
   return reasons.length?[{id:p.id,invoiceId:p.invoice_id,projectId:p.project_id,amount:p.amount,reasons}]:[];
 });
 const excess=ledger.issued.flatMap(i=>{const amount=(allocated.get(i.id)??0)-cents(i.total);return amount>0?[{id:i.id,invoiceNumber:i.invoice_number,excess:dollars(amount)}]:[];});
 const missingReceipt=expenses.filter(e=>!e.receipt_url?.trim());
 const unmatchedExpenses=effectiveCosts.filter(e=>e.project_id!==null&&!projectMap.has(e.project_id));
 const companyExpenses=effectiveCosts.filter(e=>e.project_id===null);
 const groups=new Map<string,Expense[]>();
 for(const e of expenses){if(!e.vendor.trim()||day(e.expense_date)===null)continue;const key=JSON.stringify([e.vendor.trim().toLowerCase().replace(/\s+/g," "),e.expense_date,cents(e.amount)]);const group=groups.get(key)??[];group.push(e);groups.set(key,group);}
 const duplicates=[...groups.values()].filter(g=>g.length>1).map(g=>({vendor:g[0]!.vendor,date:g[0]!.expense_date,amount:g[0]!.amount,recordCount:g.length,expenseIds:g.slice(0,25).map(e=>e.id),truncated:g.length>25}));
 const portfolio=calcProjectPortfolio(projects,changes,effectiveCosts);
 const overruns=portfolio.rows.filter(r=>r.currentCostBudget!==null&&r.recordedCost>r.currentCostBudget).map(r=>({id:r.projectId,name:projectMap.get(r.projectId)?.name??null,recordedCost:r.recordedCost,costBudget:r.currentCostBudget,overrun:round2(r.recordedCost-r.currentCostBudget!)})).sort((a,b)=>b.overrun-a.overrun||a.id.localeCompare(b.id));
 const missingCosts=portfolio.rows.filter(r=>r.missingCostCount>0).map(r=>({id:r.projectId,name:projectMap.get(r.projectId)?.name??null,missingApprovedCosts:r.missingCostCount}));
 return {asOf:now.toISOString(),localDate:today,scope:"All employee-visible saved records, all dates and project statuses; not a general ledger or as-of historical balance.",
 receivables:{invoiced:ledger.invoiced,collected:ledger.collected,outstanding:ledger.outstanding,unallocatedPayments:ledger.unallocated_payments,aging:Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k,dollars(v)])) as Record<keyof typeof buckets,number>,overdueBalance:dollars(overdue.reduce((s,i)=>s+cents(i.balance),0)),overdue:limited(overdue.map(i=>({id:i.id,invoiceNumber:i.invoice_number,dueDate:i.due_date,balance:i.balance,projectId:i.project_id}))),paidStatusMismatch:limited(paidMismatch.map(i=>({id:i.id,invoiceNumber:i.invoice_number,balance:i.balance}))),clearedStatusMismatch:limited(clearedMismatch.map(i=>({id:i.id,invoiceNumber:i.invoice_number,status:i.status}))),paymentExceptions:limited(badPayments),excessAllocations:limited(excess)},
 costs:{recorded:portfolio.recordedCost,projectedProfit:portfolio.projectedProfit,companyExpenseTotal:dollars(companyExpenses.reduce((s,e)=>s+cents(e.amount),0)),unmatchedProjectExpenses:limited(unmatchedExpenses.map(e=>({id:("expense_id" in e?String(e.expense_id):e.id),projectId:e.project_id,amount:e.amount}))),missingReceiptReferences:limited(missingReceipt.map(e=>({id:e.id,vendor:e.vendor,date:e.expense_date,amount:e.amount}))),possibleDuplicateGroups:limited(duplicates),overruns:limited(overruns),missingApprovedCosts:limited(missingCosts)},
 note:"Receipt references are not verified documents. Same vendor/date/amount can be legitimate repeated purchases. Exceptions require review; nothing is edited or removed. Forecast profit is not realized profit. RLS-visible reads are not a transactional snapshot."};
}
