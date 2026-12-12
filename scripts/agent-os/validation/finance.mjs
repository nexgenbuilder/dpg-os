import assert from "node:assert/strict";
import {buildReceiptAllocationReport} from "../../../src/lib/agent-core/receipt-allocation-report.ts";
import {buildProjectLaborReport} from "../../../src/lib/agent-core/project-labor-report.ts";
export async function financeCases({check,db,privateCall,project}){
 const receiptId="00000000-0000-4000-8000-000000000010",splitId="00000000-0000-4000-8000-000000000011";
 const read=(id)=>privateCall("read_posted_receipt_source","$3::uuid,ARRAY[]::uuid[]",[id]);
 const search=(query,approval="all",attribution="all",p=null,receipt="all")=>privateCall("search_expenses","$3::date,$4::date,$5,$6,$7,$8::uuid,$9,$10::integer",["2020-01-01","2020-01-01",query,approval,attribution,p,receipt,0]);
 await check("project labor report uses actual effective allocations and unknown baseline",async()=>{
  const source=await privateCall("read_project_labor_source","$3::uuid",[project]);
  const report=buildProjectLaborReport(project,source);
  assert.equal(report.original_labor_budget_cents,null);
  assert.equal(report.baseline_status,"budget_unavailable");
  const [expected]=await db`select coalesce(sum(actual_minutes),0)::int minutes from public.workforce_current_allocations where project_id=${project}`;
  assert.equal(report.confirmed_minutes,expected.minutes);
  assert.equal(report.complete_cost_to_finish,false);
 });
 await check("posted legacy receipt remains readable without inventing unit evidence",async()=>{
  const raw=await read(receiptId),report=buildReceiptAllocationReport(receiptId,raw);
  assert.equal(report.receipt.items[0].description,"Pavers");
  assert.equal(report.receipt.items[0].unitPrice,null);
  assert.equal(report.receipt.items[0].quantity,null);
  assert.equal(report.effective_attribution[0].totalCents,2250);
  assert.equal(report.counts_in_approved_cost_view,false);
  assert.doesNotMatch(JSON.stringify(raw),/storage_path|source_sha256|receipt-private:/);
 });
 await check("approved split receipt reconciles published amounts with search attribution",async()=>{
  const raw=await read(splitId),r=buildReceiptAllocationReport(splitId,raw);
  assert.equal(r.counts_in_approved_cost_view,true);
  assert.equal(r.published_revision,1);
  assert.equal(r.effective_attribution.reduce((n,x)=>n+x.totalCents,0),2250);
  const splitProject=r.effective_attribution.find(x=>x.project_id!==null);
  assert.ok(splitProject);
  const result=await search("SYN-2","approved","project",splitProject.project_id,"reviewed");
  assert.equal(result.total,1);assert.equal(result.records[0].id,splitId);
  assert.equal(Number(result.records[0].amount),22.5);
  assert.equal(Math.round(Number(result.records[0].matched_attributed_amount)*100),splitProject.totalCents);
  const overhead=await search("SYN-2","approved","overhead");
  assert.equal(overhead.total,1);
  assert.equal(Math.round(Number(overhead.records[0].matched_attributed_amount)*100)+splitProject.totalCents,2250);
 });
 await check("expense discovery item-only match, approval filter, literal text and missing reference",async()=>{
  const r=await search("Pavers","pending_approval","all",null,"reviewed");
  assert.equal(r.total,1);assert.equal(r.records[0].id,receiptId);
  assert.equal((await search("Pavers","approved")).total,0);
  assert.equal((await search("Pavers","all","all",null,"missing_reference")).total,0);
  assert.equal((await search("%")).total,0);
  assert.equal((await search("Pavers","all","overhead")).records[0].id,receiptId);
 });
}
