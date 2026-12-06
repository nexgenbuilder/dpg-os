import {describe,it,expect} from "vitest";
import {buildReceiptAllocationReport,type PostedReceiptSource} from "./receipt-allocation-report";
const id="11111111-1111-4111-8111-111111111111",p="22222222-2222-4222-8222-222222222222";
const item=(description:string,lineTotal:string)=>({description,sku:null,quantity:null,unit:null,unitPrice:null,lineTotal});
const fixture:PostedReceiptSource={expense:{id,project_id:null,amount:108,vendor:"Demo vendor",category:"Materials",expense_date:"2026-12-05",approval_status:"pending_approval"},reviewed:{vendor:"Demo vendor",date:"2026-12-05",receiptNumber:"DEMO-1",currency:"USD",items:[item("Pavers","60"),item("Sand","40")],subtotal:"100",tax:"10",discount:"2",otherCharges:"0",total:"108",warnings:[]},latest_plan:null,publication:null,available_project_ids:[p],publication_enabled:false,generated_at:"2026-12-05T12:00:00Z"};
const split=[{line:0,project_id:p},{line:1,project_id:null}];
describe("Posted receipt intelligence",()=>{
 it("reconciles every line and previews shared charges without changing effective cost",()=>{
  const r=buildReceiptAllocationReport(id,fixture,split);
  expect(r.receipt.items).toHaveLength(2);
  expect(r.effective_attribution).toEqual([{project_id:null,totalCents:10800}]);
  expect(r.proposed_allocation?.projects).toEqual([{project_id:p,totalCents:6480},{project_id:null,totalCents:4320}]);
  expect(r.counts_in_approved_cost_view).toBe(false);expect(r.saved).toBe(false);expect(r.published).toBe(false);
 });
 it("distinguishes unpublished plan from approved published costs",()=>{
  const latest_plan={revision:2,assignments:split,expected_project_id:null};
  const publication={revision:1,assignments:split,project_totals:[{project_id:p,total_cents:6480},{project_id:null,total_cents:4320}]};
  const r=buildReceiptAllocationReport(id,{...fixture,expense:{...fixture.expense,approval_status:"approved"},latest_plan,publication});
  expect(r.counts_in_approved_cost_view).toBe(true);expect(r.published_revision).toBe(1);expect(r.latest_unpublished_plan).not.toBeNull();expect(r.effective_attribution).toEqual([{project_id:p,totalCents:6480},{project_id:null,totalCents:4320}]);
 });
 it("rejects mismatched expense, unavailable project, duplicates and bad publication totals",()=>{
  expect(()=>buildReceiptAllocationReport(id,{...fixture,expense:{...fixture.expense,amount:109}})).toThrow();
  expect(()=>buildReceiptAllocationReport(id,{...fixture,available_project_ids:[]},split)).toThrow();
  expect(()=>buildReceiptAllocationReport(id,fixture,[split[0]!,split[0]!])).toThrow();
  expect(()=>buildReceiptAllocationReport(id,{...fixture,latest_plan:{revision:1,assignments:split,expected_project_id:null},publication:{revision:1,assignments:split,project_totals:[{project_id:p,total_cents:10800}]}})).toThrow();
 });
});

it("accepts missing nullable fields on older database-validated receipts without inferring rates",()=>{
 const raw=fixture.reviewed as Record<string,unknown>;
 const r=buildReceiptAllocationReport(id,{...fixture,reviewed:{...raw,items:[{description:"Pavers",lineTotal:"60"},{description:"Sand",lineTotal:"40"}]}});
 expect(r.receipt.items[0]).toMatchObject({sku:null,quantity:null,unit:null,unitPrice:null,lineTotal:"60"});
 expect(()=>buildReceiptAllocationReport(id,{...fixture,expense:{...fixture.expense,vendor:"Wrong vendor"}})).toThrow();
});
