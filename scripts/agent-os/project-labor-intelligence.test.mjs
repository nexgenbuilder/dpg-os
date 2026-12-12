import {test} from "node:test";
import assert from "node:assert/strict";
import {projectLaborIntelligence} from "../../src/lib/project-labor-intelligence.ts";
const row=(id,actual,planned=480)=>({id,project_id:"p",scheduled_minutes:planned,actual_minutes:actual,hourly_rate_cents:2500,burden_bps:2000});
test("confirmed replaces planned and pending adds only once",()=>{
 const r=projectLaborIntelligence("p",[row("a",420),row("b",null)],500);
 assert.equal(r.confirmed_loaded_cents,21000);assert.equal(r.pending_loaded_cents,24000);assert.equal(r.tracked_commitment_cents,45000);assert.equal(r.all_scheduled_loaded_cents,48000);assert.equal(r.remaining_after_tracked_cents,5000);
});
test("absence does not retain a pending commitment",()=>{const r=projectLaborIntelligence("p",[row("a",0)],100);assert.equal(r.tracked_commitment_cents,0);assert.equal(r.remaining_after_tracked_cents,10000);});
test("distinguishes tracked and confirmed overruns",()=>{
 assert.equal(projectLaborIntelligence("p",[row("a",420),row("b",null)],300).baseline_status,"tracked_above_baseline");
 assert.equal(projectLaborIntelligence("p",[row("a",420)],200).baseline_status,"confirmed_above_baseline");
});
test("unknown budget is not zero and no percentage or false surplus is reported",()=>{const r=projectLaborIntelligence("p",[row("a",null)],null);assert.equal(r.remaining_after_tracked_cents,null);assert.equal(r.baseline_status,"budget_unavailable");});
test("rejects duplicate and cross-project allocations and invalid money/minutes",()=>{
 for(const rows of [[row("a",null),row("a",null)],[{...row("a",null),project_id:"q"}],[row("a",1441)],[{...row("a",null),burden_bps:-1}]])assert.throws(()=>projectLaborIntelligence("p",rows,100));
 assert.throws(()=>projectLaborIntelligence("p",[],NaN));
});
