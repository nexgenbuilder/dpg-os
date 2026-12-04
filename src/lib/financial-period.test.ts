import {expect,it} from "vitest";
import {buildPeriodReport,periodFor,validatePeriod,safeReportCsv,periodReportCsv,type FinancialRecords} from "./financial-period";
const now=new Date("2026-12-04T02:00:00Z");
const period={start:"2026-12-01",end:"2026-12-03"};
const records:FinancialRecords={
 projects:[{id:"p",name:"Patio",project_code:"P1",status:"ACTIVE",contract_value:1000,estimated_cost:500}],
 invoices:[{id:"a",invoice_number:"A",status:"PARTIAL",total:300,issue_date:"2026-11-30",due_date:"2026-12-01",project_id:"p"},{id:"b",invoice_number:"B",status:"SENT",total:200,issue_date:"2026-12-03",due_date:"2026-12-03",project_id:"p"},{id:"draft",invoice_number:"D",status:"DRAFT",total:500,issue_date:"2026-12-02",due_date:null,project_id:"p"}],
 payments:[{id:"1",invoice_id:"a",project_id:"wrong",amount:100,payment_date:"2026-12-01"},{id:"2",invoice_id:null,project_id:null,amount:50,payment_date:"2026-12-03"},{id:"3",invoice_id:"a",project_id:"p",amount:25,payment_date:"2026-11-29"}],
 expenses:[{id:"e1",project_id:"p",amount:600,category:"Materials",expense_date:"2026-12-02",receipt_url:"stored"},{id:"e2",project_id:null,amount:20,category:"Office",expense_date:"2026-12-03",receipt_url:null},{id:"e3",project_id:"p",amount:10,category:"Materials",expense_date:"2026-11-28",receipt_url:null}],
 changes:[]};
it("uses Pacific calendar ranges and adjacent equal-length comparisons",()=>{
 expect(periodFor("today",now)).toEqual({start:"2026-12-03",end:"2026-12-03"});
 expect(periodFor("week",now)).toEqual({start:"2026-11-30",end:"2026-12-03"});
 expect(periodFor("previous_month",now)).toEqual({start:"2026-11-01",end:"2026-11-30"});
 expect(validatePeriod(period,now)).toEqual({days:3,previous:{start:"2026-11-28",end:"2026-11-30"}});
 expect(()=>validatePeriod({start:"2026-02-30",end:"2026-03-01"},now)).toThrow();
 expect(()=>validatePeriod({...period,end:"2026-12-04"},now)).toThrow();
});
it("separates period activity, allocated payments, and lifetime balances",()=>{
 const r=buildPeriodReport(records,period,now);
 expect(r.current).toMatchObject({invoiced:200,cashReceived:150,recordedExpenses:620,receiptsLessExpenses:-470,unallocatedCash:50,missingReceiptReferences:1});
 expect(r.prior).toMatchObject({invoiced:300,cashReceived:25,recordedExpenses:10});
 expect(r.currentSavedBalances).toMatchObject({outstanding:375,overdueByDate:175,recordedLifetimeCost:630,projectedProfit:370});
 expect(r.projectComparisons.items[0]).toMatchObject({periodCash:100,periodExpenses:600,recordedLifetimeCost:610,overrun:110});
 expect(r.otherActivity).toMatchObject({companyExpenses:20,cashWithoutVisibleProject:50});
 expect(r.trend.rows).toHaveLength(3);
 expect(r.trend.rows[1]).toMatchObject({label:"2026-12-02",cashReceived:0,recordedExpenses:600});
});
it("keeps unknown approved cost forecasts unknown",()=>{
 const r=buildPeriodReport({...records,changes:[{project_id:"p",status:"APPROVED",amount:100,cost_impact:null}]},period,now);
 expect(r.currentSavedBalances.projectedProfit).toBeNull();
 expect(r.projectComparisons.items[0]?.overrun).toBeNull();
});
it("limits only detail, and exports formula-safe CSV with clear scope",()=>{
 const r=buildPeriodReport({...records,expenses:Array.from({length:51},(_,i)=>({id:String(i),project_id:null,amount:1,category:"=Category"+i,expense_date:"2026-12-01",receipt_url:null}))},period,now);
 expect(r.expenseCategories).toMatchObject({count:51,truncated:true});
 expect(r.current.recordedExpenses).toBe(51);
 expect(safeReportCsv([[" =SUM(A1)",-1,'quoted "text"']])).toBe('"\' =SUM(A1)","-1","quoted ""text"""');
 expect(periodReportCsv(r)).toContain("not historical");
});
