import {expect,it} from "vitest";
import {reviewFinancials,accountingDate} from "./financial-review";
const now=new Date("2026-12-04T02:00:00Z");
const p={id:"p",name:"Patio",project_code:"P-1",status:"ACTIVE",contract_value:1000,estimated_cost:400};
const invoice=(id:string,total:number,status:string,due_date:string|null)=>({id,invoice_number:id,project_id:"p",total,status,due_date});
const payment=(id:string,invoice_id:string|null,amount:number,project_id:string|null="p")=>({id,invoice_id,amount,project_id});
const expense=(id:string,amount:number,project_id:string|null="p",receipt_url:string|null=null)=>({id,project_id,vendor:"Supply Co",category:"Materials",expense_date:"2026-12-01",amount,receipt_url});
it("ages remaining balances without applying deposits or overpayments to unrelated invoices",()=>{
 const r=reviewFinancials([p],[invoice("a",100,"PARTIAL","2026-11-01"),invoice("b",50,"PAID","2026-12-03"),invoice("c",25,"SENT",null),invoice("d",50,"DRAFT","2026-10-01"),invoice("e",50,"SENT","2026-11-01")],[payment("1","a",20),payment("2",null,200),payment("3","d",50),payment("4","e",80)],[],[],now);
 expect(accountingDate(now)).toBe("2026-12-03");
 expect(r.receivables).toMatchObject({outstanding:155,collected:350,unallocatedPayments:200,overdueBalance:80,aging:{days31to60:80,notDue:50,unknownDue:25},paidStatusMismatch:{count:1},excessAllocations:{count:1},paymentExceptions:{count:1}});
});
it("flags missing receipt references and potential duplicates without subtracting either",()=>{
 const r=reviewFinancials([p],[],[],[expense("a",250),expense("b",250,"p","stored"),expense("c",20,null),expense("d",30,"unknown")],[],now);
 expect(r.costs).toMatchObject({recorded:550,companyExpenseTotal:20,missingReceiptReferences:{count:3},possibleDuplicateGroups:{count:1},unmatchedProjectExpenses:{count:1},overruns:{count:1,items:[{overrun:100}]}});
});
it("preserves unknown approved costs and reports payment attribution mismatches",()=>{
 const r=reviewFinancials([p],[invoice("a",100,"SENT","2026-12-03")],[payment("1","a",10,"other"),payment("2","unseen",10)],[],[{project_id:"p",status:"APPROVED",amount:100,cost_impact:null}],now);
 expect(r.costs.projectedProfit).toBeNull();expect(r.costs.missingApprovedCosts.count).toBe(1);expect(r.receivables.paymentExceptions.count).toBe(2);
});

it("uses effective project costs without counting split receipts twice in exception review",()=>{
 const second={...p,id:"q",name:"Pool",project_code:"P-2"};
 const original=expense("receipt",250,"p","stored");
 const costs=[{...original,id:"receipt:p",expense_id:"receipt",amount:100},{...original,id:"receipt:q",expense_id:"receipt",project_id:"q",amount:125},{...original,id:"receipt:company",expense_id:"receipt",project_id:null,amount:25}];
 const r=reviewFinancials([p,second],[],[],[original],[],now,costs);
 expect(r.costs).toMatchObject({recorded:250,companyExpenseTotal:25,missingReceiptReferences:{count:0},possibleDuplicateGroups:{count:0}});
});
