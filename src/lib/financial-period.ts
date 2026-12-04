import {accountingDate} from "./financial-review";
import {reconcileInvoices} from "./agent-core/receivables";
import {calcProjectPortfolio,round2,type ProjectBudgetRow,type ChangeOrderImpact} from "./estimating/calc";
export type Period={start:string;end:string};
export type PeriodPreset="today"|"week"|"month"|"previous_month";
type Project=ProjectBudgetRow&{name:string;project_code:string;status:string};
type Invoice={id:string;status:string;total:number;issue_date:string;project_id:string|null;due_date:string|null;invoice_number:string};
type Payment={id:string;invoice_id:string|null;project_id:string|null;amount:number;payment_date:string};
type Expense={id:string;project_id:string|null;amount:number;category:string;expense_date:string;receipt_url:string|null};
export type FinancialRecords={projects:Project[];invoices:Invoice[];payments:Payment[];expenses:Expense[];effectiveCosts?:Expense[];changes:ChangeOrderImpact[]};
const DAY=86400000;
function calendarDay(s:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error("Use calendar dates in YYYY-MM-DD format.");
 const t=Date.parse(s+"T00:00:00Z");
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s||s<"1900-01-01")throw Error("Invalid calendar date.");
 return t/DAY;
}
const date=(d:number)=>new Date(d*DAY).toISOString().slice(0,10);
export function periodFor(preset:PeriodPreset,now=new Date()):Period{
 const today=accountingDate(now),d=calendarDay(today);
 if(preset==="today")return {start:today,end:today};
 if(preset==="week")return {start:date(d-(new Date(d*DAY).getUTCDay()+6)%7),end:today};
 const month=today.slice(0,7)+"-01";
 if(preset==="month")return {start:month,end:today};
 const end=date(calendarDay(month)-1);
 return {start:end.slice(0,7)+"-01",end};
}
export function validatePeriod(period:Period,now:Date){
 const first=calendarDay(period.start),last=calendarDay(period.end),days=last-first+1;
 if(days<1||days>366)throw Error("Select a date range of 1 to 366 days.");
 if(period.end>accountingDate(now))throw Error("The end date cannot be in the future (Pacific time).");
 return {days,previous:{start:date(first-days),end:date(first-1)}};
}
const cents=(v:number)=>{const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n))throw Error("Invalid saved monetary amount.");return n;};
const sum=<T>(rows:T[],value:(r:T)=>number)=>rows.reduce((s,r)=>s+cents(value(r)),0)/100;
const within=(date:string,p:Period)=>date>=p.start&&date<=p.end;
const issued=(i:Invoice)=>i.status!=="DRAFT"&&i.status!=="VOID";
function activity(data:FinancialRecords,p:Period){
 const invoices=data.invoices.filter(i=>issued(i)&&within(i.issue_date,p)),payments=data.payments.filter(x=>within(x.payment_date,p)),expenses=data.expenses.filter(x=>within(x.expense_date,p));
 const cash=sum(payments,x=>x.amount),cost=sum(expenses,x=>x.amount);
 return {invoiced:sum(invoices,i=>i.total),cashReceived:cash,recordedExpenses:cost,receiptsLessExpenses:round2(cash-cost),unallocatedCash:sum(payments.filter(x=>x.invoice_id===null),x=>x.amount),invoiceCount:invoices.length,paymentCount:payments.length,expenseCount:expenses.length,missingReceiptReferences:expenses.filter(e=>!e.receipt_url?.trim()).length};
}
/** All dated activity uses present saved records, never reconstructed historical status. */
export function buildPeriodReport(data:FinancialRecords,period:Period,now:Date){
 const {days,previous}=validatePeriod(period,now);
 const current=activity(data,period),prior=activity(data,previous);
 const invoiceMap=new Map(data.invoices.map(i=>[i.id,i])),projectMap=new Map(data.projects.map(p=>[p.id,p]));
 // Allocated payments follow their actual invoice. An unavailable invoice is
 // not silently assigned to a project using contradictory payment metadata.
 const paymentProject=(p:Payment)=>p.invoice_id===null?p.project_id:invoiceMap.get(p.invoice_id)?.project_id??null;
 const payments=data.payments.filter(p=>within(p.payment_date,period)),expenses=data.expenses.filter(e=>within(e.expense_date,period));
 const grouped=new Map<string,{count:number;amount:number}>();
 for(const e of expenses){const key=e.category.trim()||"Uncategorized";const v=grouped.get(key)??{count:0,amount:0};v.count++;v.amount+=cents(e.amount);grouped.set(key,v);}
 const categories=[...grouped].map(([category,v])=>({category,count:v.count,amount:v.amount/100})).sort((a,b)=>b.amount-a.amount||a.category.localeCompare(b.category));
 // Daily buckets include zero-activity days. Up to 366 dates; return only
 // monthly aggregates for long ranges to limit tool output.
 const bucketMode=days<=31?"day":"month";
 const buckets=new Map<string,{invoiced:number;cashReceived:number;recordedExpenses:number}>();
 for(let d=calendarDay(period.start);d<=calendarDay(period.end);d++){const key=bucketMode==="day"?date(d):date(d).slice(0,7);if(!buckets.has(key))buckets.set(key,{invoiced:0,cashReceived:0,recordedExpenses:0});}
 const add=(d:string,key:"invoiced"|"cashReceived"|"recordedExpenses",value:number)=>{const b=buckets.get(bucketMode==="day"?d:d.slice(0,7));if(b)b[key]+=cents(value);};
 for(const i of data.invoices)if(issued(i)&&within(i.issue_date,period))add(i.issue_date,"invoiced",i.total);
 for(const p of payments)add(p.payment_date,"cashReceived",p.amount);
 for(const e of expenses)add(e.expense_date,"recordedExpenses",e.amount);
 const ledger=reconcileInvoices(data.invoices,data.payments);
 const effectiveCosts=data.effectiveCosts??data.expenses;
 const periodCosts=effectiveCosts.filter(e=>within(e.expense_date,period));
 const portfolio=calcProjectPortfolio(data.projects,data.changes,effectiveCosts);
 const projectRows=portfolio.rows.map(p=>{const info=projectMap.get(p.projectId)!;return {id:p.projectId,name:info.name,code:info.project_code,status:info.status,periodCash:sum(payments.filter(x=>paymentProject(x)===p.projectId),x=>x.amount),periodExpenses:sum(periodCosts.filter(x=>x.project_id===p.projectId),x=>x.amount),currentContract:p.currentContract,currentCostBudget:p.currentCostBudget,recordedLifetimeCost:p.recordedCost,forecastCost:p.forecastCost,projectedProfit:p.projectedProfit,marginPercent:p.marginPercent,missingCostCount:p.missingCostCount,overrun:p.currentCostBudget===null?null:round2(Math.max(0,p.recordedCost-p.currentCostBudget))};}).sort((a,b)=>(b.overrun??0)-(a.overrun??0)||b.missingCostCount-a.missingCostCount||b.periodExpenses-a.periodExpenses||a.id.localeCompare(b.id));
 const overdue=ledger.issued.filter(i=>i.balance>0&&i.due_date!==null&&i.due_date<accountingDate(now)).sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date))||a.id.localeCompare(b.id));
 const limited=<T>(rows:T[],max:number)=>({count:rows.length,items:rows.slice(0,max),truncated:rows.length>max});
 return {period,previous,days,generatedAt:now.toISOString(),localDate:accountingDate(now),current,prior,change:{invoiced:round2(current.invoiced-prior.invoiced),cashReceived:round2(current.cashReceived-prior.cashReceived),recordedExpenses:round2(current.recordedExpenses-prior.recordedExpenses)},
 trend:{granularity:bucketMode,rows:[...buckets].map(([label,v])=>({label,invoiced:v.invoiced/100,cashReceived:v.cashReceived/100,recordedExpenses:v.recordedExpenses/100}))},
 expenseCategories:limited(categories,50),projectComparisons:limited(projectRows,50),
 otherActivity:{companyExpenses:sum(periodCosts.filter(e=>e.project_id===null),e=>e.amount),unavailableProjectExpenses:sum(periodCosts.filter(e=>e.project_id!==null&&!projectMap.has(e.project_id)),e=>e.amount),cashWithoutVisibleProject:sum(payments.filter(p=>{const id=paymentProject(p);return id===null||!projectMap.has(id);}),p=>p.amount)},
 currentSavedBalances:{outstanding:ledger.outstanding,overdueByDate:sum(overdue,i=>i.balance),overdue:limited(overdue.map(i=>({id:i.id,invoiceNumber:i.invoice_number,dueDate:i.due_date,balance:i.balance})),25),contracted:portfolio.contracted,recordedLifetimeCost:portfolio.recordedCost,projectedProfit:portfolio.projectedProfit,missingCostCount:portfolio.missingCostCount},
 notes:["Period activity uses stored issue/payment/expense dates and current invoice statuses. Previous period is the immediately preceding equal-length range.","Current saved balances and lifetime forecasts include all visible saved records, independent of selected period. They are not historical as-of balances.","Receipts less recorded expenses is not net income or bank cash flow; expenses may not be paid, and other cash movements are not represented.","No historical status reconstruction, accrual recognition, payroll projection or currency conversion. Detail caps do not limit totals. Reads are not a transactional snapshot."]};
}
export type PeriodReport=ReturnType<typeof buildPeriodReport>;

/** Quote CSV fields and neutralize formulas in untrusted text, including whitespace prefixes. */
export function safeReportCsv(rows:(string|number)[][]){
 return rows.map(row=>row.map(value=>{
  const raw=String(value);
  const safe=typeof value==="string"&&/^[\s\u0000-\u001f]*[=+\-@]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replace(/"/g,'""')+'"';
 }).join(",")).join("\r\n");
}
export function periodReportCsv(r:PeriodReport){
 const rows:(string|number)[][]=[["DPG financial activity",r.period.start,r.period.end],["Previous comparison",r.previous.start,r.previous.end],["Generated",r.generatedAt],["Metric","Selected period","Previous equal-length period"],
 ...Object.entries(r.current).map(([key,v])=>[key,v,r.prior[key as keyof typeof r.prior]]),[],["Current saved balances (all saved dates, not historical)",r.localDate],["Outstanding",r.currentSavedBalances.outstanding],["Overdue by date",r.currentSavedBalances.overdueByDate],["Contracted",r.currentSavedBalances.contracted],["Projected profit",r.currentSavedBalances.projectedProfit??"Unknown"],["Other period attribution","Amount"],...Object.entries(r.otherActivity),[],["Trend", "Invoiced","Cash received","Recorded expenses"],...r.trend.rows.map(v=>[v.label,v.invoiced,v.cashReceived,v.recordedExpenses]),[],["Expense category (limited detail)","Count","Amount"],...r.expenseCategories.items.map(v=>[v.category,v.count,v.amount]),["Categories shown",r.expenseCategories.items.length,"Total categories",r.expenseCategories.count],[],["Project (limited detail)","Code","Period cash","Period expenses","Lifetime contract","Lifetime cost budget","Lifetime recorded cost","Forecast cost","Projected profit","Margin %","Recorded overrun"],...r.projectComparisons.items.map(p=>[p.name,p.code,p.periodCash,p.periodExpenses,p.currentContract,p.currentCostBudget??"Unknown",p.recordedLifetimeCost,p.forecastCost??"Unknown",p.projectedProfit??"Unknown",p.marginPercent??"Unknown",p.overrun??"Unknown"]),["Projects shown",r.projectComparisons.items.length,"Total projects",r.projectComparisons.count],[],["Notes"],...r.notes.map(n=>[n])];
 return safeReportCsv(rows);
}
